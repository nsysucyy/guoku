#!/usr/bin/env bash
# 部署到 NUC：先測試和打包，放到新資料夾再切過去；起不來就自動換回上一版。
# 要先能 ssh nucroot（見 on4g-infra 的 CLAUDE.md「登入流程」）。
set -euo pipefail
cd "$(dirname "$0")"
# 版本名稱帶著 commit，所以線上內容一定要跟 commit 一樣
dirty="$(git status --porcelain)"
[ -z "$dirty" ] || { printf '還有沒 commit 的改動，不部署（版本名稱上的 commit 會跟實際內容對不起來）。先 commit 或收掉這些：\n%s\n' "$dirty"; exit 1; }
commit="$(git rev-parse HEAD)"
python3 tools/font.py --check
node tools/build.mjs
# 兩組測試互不相干，同時跑
node tests/play.mjs & play=$!
npm test >/tmp/guoku-test.log 2>&1 || { grep -E '^not ok|error:' /tmp/guoku-test.log; wait $play || true; echo '測試沒過，不部署'; exit 1; }
wait $play || { echo '瀏覽器試玩沒過，不部署'; exit 1; }
ver="$(date +%Y%m%d-%H%M%S)-${commit:0:7}"
tar czf - dist server.py guoku.service | ssh nucroot "set -e
mkdir -p /opt/guoku/releases/$ver && tar xzf - -C /opt/guoku/releases/$ver && chown -R root:root /opt/guoku/releases/$ver && chmod -R a+rX /opt/guoku
old=\$(readlink /opt/guoku/current || true)
ln -sfn /opt/guoku/releases/$ver /opt/guoku/current
install -m 644 /opt/guoku/current/guoku.service /etc/systemd/system/guoku.service
systemctl daemon-reload; systemctl enable -q guoku; systemctl restart guoku
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 1; curl -fsS -m 3 http://192.168.8.200:8015/healthz >/dev/null 2>&1 && ok=1 && break; done
if [ -z \"\${ok:-}\" ]; then
  journalctl -u guoku -n 20 --no-pager
  [ -n \"\$old\" ] && ln -sfn \"\$old\" /opt/guoku/current && systemctl restart guoku && echo '起不來，已換回上一版'
  exit 1
fi
ls -1d /opt/guoku/releases/* | sort | head -n -5 | xargs -r rm -rf
echo '部署完成 $ver'"
