const canvas = wx.createCanvas();
require('./src/arena.js');
require('./src/game.js');
require('./src/campaign-map.js');
require('./src/campaign.js');
require('./src/campaign-view.js');
require('./src/wechat.js');
globalThis.startLastStandWeChat(canvas, wx);
