import { useState } from 'react';
import { Clock, Trophy } from 'lucide-react';
import { UserGame, GameStatusLabels, GameStatusColors, PlatformLabels } from '@/types';
import { formatPlaytime } from '@/utils/format';

interface GameCardProps {
  userGame: UserGame;
  onClick?: () => void;
}

export function GameCard({ userGame, onClick }: GameCardProps) {
  const { game, status, platform, playtime_minutes, achievements_earned, achievements_total } = userGame;
  const [failedCover, setFailedCover] = useState<string>();
  
  const statusColorClass = GameStatusColors[status];
  const statusLabel = GameStatusLabels[status];
  const platformLabel = PlatformLabels[platform];
  
  const achievementRate = achievements_total > 0 
    ? Math.round((achievements_earned / achievements_total) * 100) 
    : 0;
  
  return (
    <article className="game-card group min-w-0 bg-surface rounded-xl border border-border hover:border-primary/50 focus-within:border-primary">
      {/* Cover Image */}
      <div className="relative aspect-[3/4] overflow-hidden">
        {game.cover_image && game.cover_image !== failedCover ? (
          <img
            src={game.cover_image}
            alt={game.name}
            className="w-full h-full object-cover"
            loading="lazy"
            onError={() => setFailedCover(game.cover_image)}
          />
        ) : (
          <div className="w-full h-full bg-surface-light flex items-center justify-center">
            <span className="text-4xl">🎮</span>
          </div>
        )}
        
        {/* Hover Overlay */}
        <div className="game-overlay flex flex-col justify-end p-4">
          <div className="space-y-2">
            {/* Playtime */}
            {playtime_minutes > 0 && (
              <div className="flex items-center gap-2 text-white/90 text-sm">
                <Clock className="w-4 h-4" />
                <span>{formatPlaytime(playtime_minutes)}</span>
              </div>
            )}
            
            {/* Achievements */}
            {achievements_total > 0 && (
              <div className="flex items-center gap-2 text-white/90 text-sm">
                <Trophy className="w-4 h-4" />
                <span>{achievements_earned}/{achievements_total} ({achievementRate}%)</span>
              </div>
            )}
            
            {/* User Rating */}
            {userGame.user_rating && (
              <div className="flex items-center gap-1">
                <span className="text-yellow-400">{'★'.repeat(userGame.user_rating)}</span>
                <span className="text-yellow-400/50">{'★'.repeat(10 - userGame.user_rating)}</span>
              </div>
            )}
          </div>
        </div>

        <div id={`game-labels-${userGame.id}`} className="absolute inset-x-2 top-2 flex flex-wrap items-start justify-between gap-1">
          <span className={`status-badge ${statusColorClass}`}>{statusLabel}</span>
          <span className="status-badge bg-surface/80 text-text-primary backdrop-blur-sm">{platformLabel}</span>
        </div>
      </div>
      
      {/* Game Info */}
      <div className="p-3">
        <h3 id={`game-title-${userGame.id}`} className="font-semibold text-text-primary line-clamp-2 group-hover:text-primary transition-colors break-words">
          {game.name}
        </h3>
        {game.developer && (
          <p className="text-xs text-text-muted mt-1">{game.developer}</p>
        )}
      </div>
      {onClick && (
        <button
          type="button"
          id={`game-card-${userGame.id}`}
          aria-labelledby={`game-title-${userGame.id}`}
          aria-describedby={`game-labels-${userGame.id}`}
          onClick={onClick}
          className="absolute inset-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        />
      )}
    </article>
  );
}
