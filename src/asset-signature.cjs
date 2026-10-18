'use strict';
const crypto=require('node:crypto');
function itemText(item){return `title: ${item.name} | text: ${[item.name,item.tags.join(', '),item.notes,item.url].join('\n')}`.slice(0,12000);}
function itemSignature(item){return crypto.createHash('sha256').update(JSON.stringify([item.contentHash||item.sha256,itemText(item)])).digest('hex');}
module.exports={itemText,itemSignature};
