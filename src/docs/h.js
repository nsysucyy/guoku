// 公文的寫法。speed＝公文夾顏色：red 最速件、blue 速件、white 普通件、yellow 機密件、green 立委質詢
// fx：fund 億元、cpi／jobs 百分點、fx 台幣、mood 民調；own/opp/third/ind＝各黨對你的態度；dirt＝不乾淨的事
// later：[{ in: 幾季後, fx, say, doc, p: 機率 }]
export const doc = (id, speed, org, title, body, opts, ext = {}) => ({ id, speed, org, title, body, opts, ...ext });
export const yes = (fx, say, ext = {}) => ({ label: '准', fx, say, ...ext });
export const no = (fx, say, ext = {}) => ({ label: '駁回', fx, say, ...ext });
export const wait = (say = '退回去再研議。半年後會再送來，通常會變貴。', ext = {}) => ({ label: '再研議', defer: true, say, ...ext });
export const o = (label, fx, say, ext = {}) => ({ label, fx, say, ...ext });
