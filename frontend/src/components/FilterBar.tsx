import { Search, Filter, Gamepad2 } from 'lucide-react';
import { GameStatus, Platform, GameStatusLabels, PlatformLabels } from '@/types';
import { useGameStore } from '@/stores/gameStore';

export function FilterBar() {
  const { filter, setFilter } = useGameStore();
  
  const handleStatusChange = (status: string) => {
    setFilter({ ...filter, status: status as GameStatus || undefined });
  };
  
  const handlePlatformChange = (platform: string) => {
    setFilter({ ...filter, platform: platform as Platform || undefined });
  };
  
  const handleSearchChange = (search: string) => {
    setFilter({ ...filter, search: search || undefined });
  };
  
  return (
    <div className="glass-panel p-4 space-y-4">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
        <input
          type="text"
          placeholder="搜索游戏..."
          aria-label="搜索游戏库"
          value={filter.search || ''}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="input-field pl-10"
        />
      </div>
      
      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        {/* Status Filter */}
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-text-secondary" />
          <select
            aria-label="筛选状态"
            value={filter.status || ''}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="bg-surface-light border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:border-primary outline-none"
          >
            <option value="">全部状态</option>
            {Object.entries(GameStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        
        {/* Platform Filter */}
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-4 h-4 text-text-secondary" />
          <select
            aria-label="筛选平台"
            value={filter.platform || ''}
            onChange={(e) => handlePlatformChange(e.target.value)}
            className="bg-surface-light border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:border-primary outline-none"
          >
            <option value="">全部平台</option>
            {Object.entries(PlatformLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        
        {/* Clear Filters */}
        {(filter.status || filter.platform || filter.search) && (
          <button
            onClick={() => setFilter({})}
            className="text-sm text-primary hover:text-primary-dark transition-colors"
          >
            清除筛选
          </button>
        )}
      </div>
    </div>
  );
}
