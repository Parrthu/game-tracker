import { create } from 'zustand';
import { UserGame, UserGameStats, UserGameFilter, UserGameEdit, GameStatus, Platform } from '@/types';
import { api, apiErrorMessage } from '@/services/api';

interface GameState {
  games: UserGame[];
  stats: UserGameStats | null;
  isLoading: boolean;
  listError: string | null;
  filter: UserGameFilter;
  fetchGames: () => Promise<void>;
  fetchStats: () => Promise<void>;
  addToLibrary: (game: { game_id: number } | { name: string }, status: GameStatus, platform: Platform) => Promise<void>;
  updateGame: (userGameId: number, data: UserGameEdit) => Promise<UserGame>;
  removeGame: (userGameId: number) => Promise<void>;
  syncSteam: () => Promise<void>;
  setFilter: (filter: UserGameFilter) => void;
}

export const useGameStore = create<GameState>((set, get) => {
  let listRequest = 0;
  let statsRequest = 0;

  function refreshLibrary() {
    return Promise.all([get().fetchGames(), get().fetchStats()]);
  }

  return {
    games: [],
    stats: null,
    isLoading: true,
    listError: null,
    filter: {},

    fetchGames: async () => {
      const request = ++listRequest;
      const { status, platform, search } = get().filter;
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (platform) params.set('platform', platform);
      if (search?.trim()) params.set('search', search.trim());
      set({ isLoading: true, listError: null });
      try {
        const games = await api.get<UserGame[]>('/games/library', { params });
        if (request === listRequest) set({ games, isLoading: false });
      } catch (error) {
        if (request === listRequest) {
          set({ listError: apiErrorMessage(error, '暂时无法加载游戏库'), isLoading: false });
        }
      }
    },

    fetchStats: async () => {
      const request = ++statsRequest;
      try {
        const stats = await api.get<UserGameStats>('/games/library/stats');
        if (request === statsRequest) set({ stats });
      } catch {
        if (request === statsRequest) set({ stats: null });
      }
    },

    addToLibrary: async (game, status, platform) => {
      try {
        const path = 'name' in game ? '/games/library/manual' : '/games/library';
        await api.post(path, { ...game, status, platform });
      } catch (error) {
        throw new Error(apiErrorMessage(error, '暂时无法添加游戏，请重试。'));
      }
      void refreshLibrary();
    },

    updateGame: async (userGameId, data) => {
      try {
        const updated = await api.put<UserGame>(`/games/library/${userGameId}`, data);
        void refreshLibrary();
        return updated;
      } catch (error) {
        throw new Error(apiErrorMessage(error, '暂时无法保存，请重试。'));
      }
    },

    removeGame: async (userGameId) => {
      try {
        await api.delete(`/games/library/${userGameId}`);
      } catch (error) {
        throw new Error(apiErrorMessage(error, '暂时无法移除游戏，请重试。'));
      }
      void refreshLibrary();
    },

    syncSteam: async () => {
      await api.post('/games/sync/steam');
      await refreshLibrary();
    },

    setFilter: (filter) => {
      set({ filter });
      void get().fetchGames();
    },
  };
});
