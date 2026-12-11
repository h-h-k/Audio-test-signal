import React, { useState } from 'react';
import { BookmarkPlus, Trash2, Check } from 'lucide-react';
import { CalibrationConfig, CalibrationPreset } from '../utils/audioMath';

interface PresetPanelProps {
  presets: CalibrationPreset[];
  currentConfig: CalibrationConfig;
  onSelectPreset: (preset: CalibrationPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
}

export const PresetPanel: React.FC<PresetPanelProps> = ({
  presets,
  currentConfig,
  onSelectPreset,
  onSavePreset,
  onDeletePreset,
}) => {
  const [newName, setNewName] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setNewName('');
    setIsAdding(false);
  };

  return (
    <section
      id="presets"
      aria-label="校准参数预设库"
      className="rounded-2xl border border-[#242D40] bg-[#121722] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">校准预设组</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            一键加载标准音频测试参数，或保存当前频率、电平与时长组合
          </p>
        </div>

        {!isAdding && (
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            className="flex min-h-[44px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-[#2A364F] bg-[#181F2E] px-4 py-2 text-xs font-medium text-cyan-300 transition-colors hover:border-cyan-500/50 hover:bg-[#1E293B]"
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            保存当前为预设
          </button>
        )}
      </div>

      {isAdding && (
        <form
          onSubmit={handleSave}
          className="mb-4 flex flex-col gap-2 rounded-xl border border-[#2A364F] bg-[#0B0E14] p-3 sm:flex-row sm:items-center"
        >
          <label htmlFor="preset-name-input" className="sr-only">
            预设名称
          </label>
          <input
            id="preset-name-input"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={`例如：左声道 ${currentConfig.frequencyHz}Hz (${currentConfig.dbfs.toFixed(1)}dBFS)`}
            maxLength={40}
            autoFocus
            className="min-h-[44px] flex-1 rounded-lg border border-[#2A364F] bg-[#121722] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={!newName.trim()}
              className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              确认保存
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAdding(false);
                setNewName('');
              }}
              className="min-h-[44px] whitespace-nowrap shrink-0 rounded-lg border border-[#2A364F] px-3 text-xs font-medium text-slate-300 hover:bg-[#181F2E]"
            >
              取消
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {presets.map((preset) => {
          const isMatch =
            preset.frequencyHz === currentConfig.frequencyHz &&
            Math.abs(preset.dbfs - currentConfig.dbfs) < 0.05 &&
            preset.durationMode === currentConfig.durationMode &&
            (preset.durationMode === 'continuous' ||
              Math.abs(preset.durationSec - currentConfig.durationSec) < 0.05) &&
            preset.channelMode === currentConfig.channelMode;

          const chLabel =
            preset.channelMode === 'left'
              ? '左声道 L'
              : preset.channelMode === 'right'
                ? '右声道 R'
                : '立体声 L+R';

          const durLabel =
            preset.durationMode === 'continuous'
              ? '连续输出'
              : `${preset.durationSec.toFixed(1)} s`;

          return (
            <div
              key={preset.id}
              className={`group flex items-stretch justify-between rounded-xl border transition-colors ${
                isMatch
                  ? 'border-cyan-500/60 bg-cyan-950/20'
                  : 'border-[#242D40] bg-[#0B0E14] hover:border-[#334155]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPreset(preset)}
                className="flex min-h-[56px] flex-1 flex-col items-start justify-center px-3.5 py-2.5 text-left"
              >
                <span className="line-clamp-1 text-xs font-semibold text-slate-100">
                  {preset.name}
                </span>
                <span className="font-mono-tabular mt-1 text-[11px] text-slate-400">
                  {preset.frequencyHz} Hz · {preset.dbfs.toFixed(1)} dBFS · {durLabel} · {chLabel}
                </span>
              </button>

              {!preset.builtin && (
                <button
                  type="button"
                  aria-label={`删除预设 ${preset.name}`}
                  onClick={() => onDeletePreset(preset.id)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-r-xl text-slate-500 transition-colors hover:bg-rose-950/40 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
