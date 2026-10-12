const fs = require('node:fs');
const path = require('node:path');

function seedLibrary(library, projectRoot) {
  if (library.meta.revision !== 1 || library.count() || library.meta.folders.length) return;
  const sampleRoot = path.join(projectRoot, 'samples');
  fs.mkdirSync(sampleRoot, { recursive: true });
  const designs = [
    ['Soft forms', '#d9cec0', '#6f8372', 'design'], ['Blue hour', '#162b50', '#86b8d5', 'photography'],
    ['SUNDAY', '#ef5f39', '#f7e7c2', 'typography'], ['Quiet space', '#dedacb', '#8c9789', 'architecture'],
    ['Botanical study', '#294a3c', '#b5c79b', 'illustration'], ['CURVE', '#d9bad3', '#734981', 'design'],
    ['Golden objects', '#cc9b5d', '#302a27', 'product'], ['Coastal light', '#b9d6d1', '#f1e8cd', 'photography'],
    ['MONO', '#e4e4df', '#272b34', 'typography'], ['Red balance', '#752b33', '#efb9a5', 'illustration'],
    ['Paper house', '#a5b2c0', '#ebddcb', 'architecture'], ['Color notes', '#ecbd45', '#c85644', 'design'],
  ];
  const folderByKind = {};
  for (const name of ['design', 'photography', 'typography', 'architecture', 'illustration', 'product']) folderByKind[name] = library.createFolder({ name: ({design:'디자인',photography:'사진',typography:'타이포그래피',architecture:'건축',illustration:'일러스트',product:'제품'})[name] }).id;
  designs.forEach(([name, background, accent, kind], index) => {
    const height = [400, 520, 360, 470][index % 4];
    const body = index % 3 === 0 ? `<ellipse cx="170" cy="${height * .5}" rx="145" ry="90" fill="${accent}" transform="rotate(-25 170 ${height*.5})"/><circle cx="290" cy="${height*.38}" r="76" fill="#faf6e9" opacity=".6"/>` : index % 3 === 1 ? `<rect x="70" y="${height*.25}" width="170" height="${height*.48}" rx="84" fill="${accent}"/><path d="M235 ${height*.82}V${height*.3}h100v${height*.52}" fill="#f7efdd" opacity=".7"/>` : `<text x="36" y="${height*.45}" fill="${accent}" font-family="Arial,sans-serif" font-size="${name.length>8?48:74}" font-weight="bold">${name}</text><path d="M40 ${height*.57}h330" stroke="${accent}" stroke-width="7"/><text x="40" y="${height*.75}" fill="${accent}" font-family="Arial,sans-serif" font-size="15" letter-spacing="5">FORM / COLOR / SPACE</text>`;
    const file = path.join(sampleRoot, `sample-${String(index+1).padStart(2,'0')}.svg`);
    fs.writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="${height}" viewBox="0 0 420 ${height}"><rect width="420" height="${height}" fill="${background}"/>${body}<text x="28" y="${height-28}" fill="${accent}" font-family="Arial,sans-serif" font-size="12" letter-spacing="2">NEST — ORIGINAL SAMPLE ${index+1}</text></svg>`);
    const result = library.importFiles([file], { folderId: folderByKind[kind], tags: [kind, '샘플'] });
    if (result.added[0]) library.updateItems([result.added[0].id], { name, rating: index % 4 === 0 ? 5 : 0, notes: '이 프로젝트에서 직접 생성한 검증용 자료입니다.' });
  });
  library.createSmartFolder({ name: '별점 4 이상', rules: { match: 'all', conditions: [{ field: 'rating', op: 'gte', value: 4 }] } });
}
module.exports = { seedLibrary };
