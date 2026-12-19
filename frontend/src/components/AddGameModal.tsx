import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { X, Search, Gamepad2 } from 'lucide-react';
import { Game, GameStatus, Platform, GameStatusLabels, PlatformLabels } from '@/types';
import { api, apiErrorMessage } from '@/services/api';
import { useGameStore } from '@/stores/gameStore';
import toast from 'react-hot-toast';
import { LibraryDialog } from '@/components/LibraryDialog';

interface AddGameModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type CatalogGame = Pick<Game, 'id' | 'name' | 'cover_image' | 'developer'>;

export function AddGameModal({ isOpen, onClose }: AddGameModalProps) {
  const addToLibrary = useGameStore(state => state.addToLibrary);
  const [mode, setMode] = useState<'manual' | 'catalog'>('manual');
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const [catalog, setCatalog] = useState<CatalogGame[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedGame, setSelectedGame] = useState<CatalogGame | null>(null);
  const [status, setStatus] = useState<GameStatus>('not_started');
  const [platform, setPlatform] = useState<Platform>('other');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (error && !saving) (mode === 'manual' ? nameField.current : addButton.current)?.focus();
  }, [error, mode, saving]);

  useEffect(() => {
    if (!isOpen || mode !== 'catalog' || selectedGame) return;
    const controller = new AbortController();
    const query = search.trim();
    setCatalogLoading(true);
    setCatalogError(null);
    api.get<CatalogGame[]>(query ? '/games/search' : '/games/all', {
      params: query ? { q: query } : undefined,
      signal: controller.signal,
    }).then(games => {
      if (!controller.signal.aborted) setCatalog(games);
    }).catch(error => {
      if (!controller.signal.aborted) setCatalogError(apiErrorMessage(error, '暂时无法加载游戏目录。'));
    }).finally(() => {
      if (!controller.signal.aborted) setCatalogLoading(false);
    });
    return () => controller.abort();
  }, [isOpen, mode, search, selectedGame]);

  function close() {
    setMode('manual');
    setName('');
    setSearch('');
    setCatalog([]);
    setSelectedGame(null);
    setStatus('not_started');
    setPlatform('other');
    setError(null);
    onClose();
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (mode === 'manual' && !name.trim()) {
      setError('请填写游戏名称。');
      return;
    }
    if (mode === 'catalog' && !selectedGame) return;

    setSaving(true);
    setError(null);
    try {
      const game = mode === 'catalog' && selectedGame
        ? { game_id: selectedGame.id }
        : { name: name.trim() };
      await addToLibrary(game, status, platform);
      toast.success('游戏已添加到库中');
      close();
    } catch (error) {
      setError(error instanceof Error ? error.message : '暂时无法添加游戏，请重试。');
    } finally {
      setSaving(false);
    }
  }

  function changeMode(next: 'manual' | 'catalog') {
    if (next === mode) return;
    setMode(next);
    setPlatform(next === 'manual' ? 'other' : 'steam');
    setError(null);
  }

  return (
    <LibraryDialog isOpen={isOpen} busy={saving} titleId="add-game-title" onClose={close}>
      <form onSubmit={handleAdd} className="flex min-h-0 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between px-4 py-3 sm:p-6 border-b border-border">
          <h2 id="add-game-title" className="text-xl font-semibold">添加游戏到库</h2>
          <button type="button" aria-label="关闭" disabled={saving} onClick={close} className="p-2 hover:bg-surface-light rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <fieldset disabled={saving} className="min-w-0 p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={mode === 'manual'} className={mode === 'manual' ? 'btn-primary' : 'btn-secondary'} onClick={() => changeMode('manual')}>手动录入</button>
              <button type="button" aria-pressed={mode === 'catalog'} className={mode === 'catalog' ? 'btn-primary' : 'btn-secondary'} onClick={() => changeMode('catalog')}>从目录选择</button>
            </div>
            {mode === 'manual' ? (
              <label className="block text-sm text-text-secondary">
                游戏名称
                <input
                  ref={nameField}
                  data-dialog-focus
                  className="input-field mt-2"
                  value={name}
                  onChange={event => {
                    setName(event.target.value);
                    setError(null);
                  }}
                  maxLength={255}
                  required
                />
              </label>
            ) : selectedGame ? (
              <div className="flex items-center justify-between gap-3 p-4 bg-surface-light rounded-xl">
                <span className="font-medium">{selectedGame.name}</span>
                <button type="button" onClick={() => setSelectedGame(null)} className="text-sm text-primary">更换</button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                  <input className="input-field pl-10" aria-label="搜索游戏目录" placeholder="搜索游戏目录" value={search} onChange={event => setSearch(event.target.value)} />
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {catalogLoading ? <p role="status">正在加载目录…</p> :
                    catalogError ? <p role="alert" className="text-red-300">{catalogError}</p> :
                    catalog.length ? catalog.map(game => (
                      <button type="button" key={game.id} onClick={() => setSelectedGame(game)} className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-surface-light text-left">
                        {game.cover_image ? <img src={game.cover_image} alt="" className="w-12 h-16 object-cover rounded-lg" loading="lazy" /> :
                          <Gamepad2 className="w-6 h-6 text-text-muted" />}
                        <span>{game.name}{game.developer && <small className="block text-text-muted">{game.developer}</small>}</span>
                      </button>
                    )) : <p className="text-text-secondary">{search.trim() ? '没有找到匹配的游戏。' : '游戏目录为空。'}</p>}
                </div>
              </>
            )}

            {(mode === 'manual' || selectedGame) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-sm text-text-secondary">
                  游玩状态
                  <select className="input-field mt-2" value={status} onChange={event => setStatus(event.target.value as GameStatus)}>
                    {Object.entries(GameStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="block text-sm text-text-secondary">
                  游戏平台
                  <select className="input-field mt-2" value={platform} onChange={event => setPlatform(event.target.value as Platform)}>
                    {Object.entries(PlatformLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
              </div>
            )}
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          </fieldset>
        </div>

        {(mode === 'manual' || selectedGame) && (
          <footer className="shrink-0 px-4 py-3 sm:p-6 border-t border-border flex gap-3">
            <button ref={addButton} type="submit" disabled={saving} className="btn-primary flex-1 disabled:opacity-50">{saving ? '正在添加…' : '添加到库'}</button>
            <button type="button" disabled={saving} onClick={close} className="btn-secondary px-6">取消</button>
          </footer>
        )}
      </form>
    </LibraryDialog>
  );
}
