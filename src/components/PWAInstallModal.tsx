import React from 'react';
import { Download, FileCode2, Smartphone, X } from 'lucide-react';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  canPromptInstall: boolean;
  isIOS: boolean;
  onTriggerInstall: () => Promise<void>;
  onDownloadOfflineHtml: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  canPromptInstall,
  isIOS,
  onTriggerInstall,
  onDownloadOfflineHtml,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-dialog-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-[#242D40] bg-[#121722] p-6 shadow-2xl sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h3 id="install-dialog-title" className="text-base font-semibold text-slate-100">
              安卓完全离线使用方案
            </h3>
          </div>
          <button
            type="button"
            aria-label="关闭安装说明"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-[#1E293B] hover:text-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-4">
          <div className="text-xs font-semibold text-cyan-300">
            推荐方案：下载纯本地单文件版（无需访问 run.app）
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            点击下方按钮下载单个 HTML 文件（约 13 KB），通过微信、QQ 或数据线发送到安卓手机，直接用手机 Chrome、Edge 或系统浏览器打开即可 100% 离线发声与导出 WAV。
          </p>
          <button
            type="button"
            onClick={() => {
              onDownloadOfflineHtml();
              onClose();
            }}
            className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            <FileCode2 className="h-4 w-4" aria-hidden="true" />
            下载安卓离线单文件版 (.html)
          </button>
        </div>

        {canPromptInstall ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => void onTriggerInstall()}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#2A364F] bg-[#181F2E] px-4 text-sm font-semibold text-slate-100 transition-colors hover:bg-[#1E293B]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              安装为 PWA 桌面应用
            </button>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-[#242D40] bg-[#0B0E14] p-3.5 text-xs leading-relaxed text-slate-400">
            {isIOS
              ? 'iOS Safari 用户可点击底部分享图标并选择「添加到主屏幕」。'
              : '如需原生 APK 安装包，请导出本工程代码并用工程根目录中的 /android Gradle 工程在 Android Studio 或 GitHub Actions 中直接打包生成 APK。'}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 min-h-[44px] w-full rounded-xl border border-[#2A364F] bg-[#181F2E] text-sm font-medium text-slate-200 hover:bg-[#1E293B]"
        >
          关闭
        </button>
      </div>
    </div>
  );
};
