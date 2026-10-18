'use strict';
// One serialized source-writing/scanning task per library, independent of UI edits.
class LinkedController {
  constructor(getLibrary, pool, { onResult = () => {}, onChanged = () => {}, blocked = () => false, interval = 2000 } = {}) {
    Object.assign(this, { getLibrary, pool, onResult, onChanged, blocked, closed: false, active: null, operations: 0 });
    this.timer = setInterval(() => this.tick().catch(() => {}), interval); this.timer.unref();
  }
  async tick() {
    if (this.closed || this.active || this.operations || this.blocked()) return;
    const target = this.getLibrary(); target.refresh();
    if (!target.meta.linkedFolders.some(root => root.enabled)) return;
    const revision = target.meta.revision;
    this.active = this.pool.run('syncLinkedFolders', { root: target.root }, 1);
    try {
      const result = await this.active;
      if (!this.closed && target === this.getLibrary()) {
        target.refresh();if(result.added.length||result.folders.length)target.clearMetadataHistory();await this.onResult(result, target);
        if (target.meta.revision !== revision) this.onChanged('linked-folder');
      }
      return result;
    } finally { this.active = null; }
  }
  async operation(action, payload = {}) {
    if (this.closed || this.operations) throw Error('폴더 연결 작업이 진행 중입니다. 완료 후 다시 시도해 주세요.');
    this.operations++;
    try {
      if (this.active) await this.active;
      const target = this.getLibrary();
      const result = await this.pool.run(action, { root: target.root, ...payload }, 5);
      target.refresh();if(action!=='retryFileMetadata')target.clearMetadataHistory();this.onChanged('linked-folder');return result;
    } finally { this.operations--; }
  }
  async idle() { if (this.active) await this.active; }
  close() { this.closed = true; clearInterval(this.timer); }
}
module.exports = { LinkedController };
