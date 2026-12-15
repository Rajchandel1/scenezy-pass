// Optimistic, account-scoped favorites with a durable background write queue.
window.ScenezySavedStore = class {
  constructor({storage, api, onError = () => {}, debounce = 180}) {
    this.storage = storage; this.api = api; this.onError = onError; this.debounce = debounce;
    this.listeners = new Set(); this.scope = 'guest'; this.user = null; this.generation = 0; this.revision = 0;
    this.synced = new Set(); this.load();
  }
  key(scope = this.scope) {return 'scenezy.saved.v1:' + scope;}
  read(scope) {
    try {
      const value = JSON.parse(this.storage?.getItem(this.key(scope)) || '{}');
      const ids=new Set(Array.isArray(value.ids) ? value.ids.filter(x => typeof x === 'string') : []);
      const pending=new Map(Object.entries(value.pending || {}).filter(([id,op]) => typeof id === 'string' && typeof op?.saved === 'boolean'));
      const synced=new Set(Array.isArray(value.synced)?value.synced:ids);
      if(!Array.isArray(value.synced))for(const [id,op] of pending)op.saved?synced.delete(id):synced.add(id);
      return {ids,pending,synced};
    } catch {return {ids:new Set(),pending:new Map(),synced:new Set()};}
  }
  load() {const value = this.read(this.scope); this.values = value.ids; this.pending = value.pending; this.synced=value.synced;}
  persist() {try {this.storage?.setItem(this.key(), JSON.stringify({ids:[...this.values],synced:[...this.synced],pending:Object.fromEntries(this.pending)}));} catch {}}
  ids() {return [...this.values];}
  has(id) {return this.values.has(id);}
  subscribe(listener) {this.listeners.add(listener); return () => this.listeners.delete(listener);}
  notify() {for (const listener of this.listeners) listener(this.ids());}
  reconcile(userId, remoteIds, snapshotRevision) {
    const scope = userId || 'guest';
    const changedScope=scope!==this.scope;
    if (changedScope) {
      this.generation++; this.scope = scope; this.user = userId || null; this.load();
    } else this.user = userId || null;
    if (Array.isArray(remoteIds) && (changedScope || snapshotRevision===undefined || snapshotRevision===this.revision)) {this.synced = new Set(remoteIds); this.values = new Set(remoteIds);}
    for (const [id, op] of this.pending) op.saved ? this.values.add(id) : this.values.delete(id);
    if (this.user) {
      const guest = this.read('guest');
      for (const id of guest.ids) if (!this.values.has(id)) {
        this.values.add(id); this.pending.set(id,{saved:true,version:this.version()});
      }
      try {this.storage?.removeItem(this.key('guest'));} catch {}
    }
    this.persist(); this.notify(); this.schedule();
  }
  version() {return Date.now() + ':' + Math.random();}
  toggle(id) {
    this.revision++;
    const saved = !this.values.has(id);
    saved ? this.values.add(id) : this.values.delete(id);
    this.pending.set(id,{saved,version:this.version()});
    this.persist(); this.notify(); this.schedule();
    return saved;
  }
  schedule() {clearTimeout(this.timer); if (this.user) this.timer = setTimeout(() => this.flush(), this.debounce);}
  async flush() {
    clearTimeout(this.timer);
    if (!this.user || this.running) return this.running;
    const generation = this.generation;
    this.running = (async () => {
      while (this.pending.size && generation === this.generation && this.user) {
        const [id, op] = this.pending.entries().next().value;
        try {
          await this.api('save',{id,saved:op.saved});
          if (generation !== this.generation) return;
          op.saved ? this.synced.add(id) : this.synced.delete(id);
          if (this.pending.get(id)?.version === op.version) this.pending.delete(id);
          this.persist();
        } catch (error) {
          if (generation !== this.generation) return;
          if (!error.status || error.status >= 500 || error.status === 401) {
            this.onError('Saved on this device. We will sync it when you are connected.');
            return;
          }
          if (this.pending.get(id)?.version === op.version) {
            this.pending.delete(id);
            this.synced.has(id) ? this.values.add(id) : this.values.delete(id);
            this.persist(); this.notify(); this.onError('This event could not be saved. Please try again.');
          }
        }
      }
    })();
    try {await this.running;} finally {this.running = null; if(generation!==this.generation&&this.user&&this.pending.size)this.schedule();}
  }
  dispose() {clearTimeout(this.timer); this.listeners.clear();}
};
