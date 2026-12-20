import { useMemo, useState } from 'react';
import {
  Cat,
  Eye,
  Glasses,
  Palette,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CAT_ACCESSORY_OPTIONS,
  CAT_BG_COLORS,
  CAT_BODY_OPTIONS,
  CAT_EYE_COLORS,
  CAT_EYE_STYLES,
  CAT_FUR_COLORS,
  CAT_PATTERN_OPTIONS,
  DEFAULT_CAT_AVATAR,
  catAvatarToDataUrl,
  randomCatAvatar,
  type CatAvatarConfig,
} from '@/features/profile/catAvatar';

type EditorTab = 'body' | 'fur' | 'eyes' | 'accessory' | 'background';

const TABS: Array<{ id: EditorTab; label: string; icon: typeof Cat }> = [
  { id: 'body', label: 'Dáng', icon: Cat },
  { id: 'fur', label: 'Lông', icon: Sparkles },
  { id: 'eyes', label: 'Mắt', icon: Eye },
  { id: 'accessory', label: 'Phụ kiện', icon: Glasses },
  { id: 'background', label: 'Nền', icon: Palette },
];

export function CatAvatarEditorModal({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (dataUrl: string) => void;
}) {
  const [config, setConfig] = useState<CatAvatarConfig>(DEFAULT_CAT_AVATAR);
  const [activeTab, setActiveTab] = useState<EditorTab>('body');

  const previewUrl = useMemo(() => catAvatarToDataUrl(config), [config]);

  if (!open) return null;

  function patch(partial: Partial<CatAvatarConfig>) {
    setConfig((prev) => ({ ...prev, ...partial }));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh sửa Ảnh đại diện Mèo Mimi"
    >
      <div className="duo-scene-pop flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-slate-100 px-6 py-4">
          <h2 className="font-heading text-xl font-extrabold text-slate-800 sm:text-2xl">
            Chỉnh sửa Ảnh đại diện
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình tạo ảnh đại diện"
            className="cursor-pointer rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
          {/* Left Preview */}
          <div
            className="flex flex-col items-center justify-center gap-4 p-8 transition-colors md:col-span-5"
            style={{ backgroundColor: config.bgColor }}
          >
            <div className="h-48 w-48 overflow-hidden rounded-full border-4 border-white shadow-lg sm:h-56 sm:w-56">
              <img
                src={previewUrl}
                alt="Xem trước avatar mèo Mimi"
                className="h-full w-full object-cover"
              />
            </div>

            <button
              type="button"
              onClick={() => setConfig(randomCatAvatar())}
              className="duo-btn-white inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold text-slate-700"
            >
              <Shuffle className="h-4 w-4" />
              <span>Ngẫu nhiên</span>
            </button>
          </div>

          {/* Right Tabs & Options */}
          <div className="flex min-h-0 flex-col border-t-2 border-slate-100 md:col-span-7 md:border-t-0 md:border-l-2">
            {/* Icon Tab Bar (Duolingo-style) */}
            <div className="flex border-b-2 border-slate-100 px-2">
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`flex flex-1 cursor-pointer flex-col items-center gap-1 border-b-[3px] px-2 py-3 text-xs font-extrabold transition ${
                      active
                        ? 'border-[#1CB0F6] text-[#1CB0F6]'
                        : 'border-transparent text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {activeTab === 'body' && (
                <div>
                  <h3 className="mb-3 font-heading text-base font-extrabold text-slate-800">
                    Dáng mèo
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    {CAT_BODY_OPTIONS.map((opt) => {
                      const active = config.body === opt.id;
                      const thumbUrl = catAvatarToDataUrl({ ...config, body: opt.id });
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patch({ body: opt.id })}
                          className={`flex cursor-pointer flex-col items-center rounded-2xl border-2 p-3 text-center transition ${
                            active
                              ? 'border-[#1CB0F6] bg-[#DDF4FF]/60 ring-2 ring-[#1CB0F6]/25'
                              : 'border-[#E5E5E5] bg-white hover:bg-slate-50'
                          }`}
                        >
                          <img src={thumbUrl} alt="" className="h-16 w-16 rounded-full object-cover" />
                          <strong className="mt-2 text-sm font-extrabold text-slate-800">
                            {opt.label}
                          </strong>
                          <span className="mt-0.5 text-[11px] font-medium text-slate-500">
                            {opt.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'fur' && (
                <div className="space-y-5">
                  <div>
                    <h3 className="mb-3 font-heading text-base font-extrabold text-slate-800">
                      Kiểu lông
                    </h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {CAT_PATTERN_OPTIONS.map((opt) => {
                        const active = config.pattern === opt.id;
                        const thumbUrl = catAvatarToDataUrl({ ...config, pattern: opt.id });
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => patch({ pattern: opt.id })}
                            className={`flex cursor-pointer flex-col items-center rounded-2xl border-2 p-2.5 transition ${
                              active
                                ? 'border-[#1CB0F6] bg-[#DDF4FF]/60 ring-2 ring-[#1CB0F6]/25'
                                : 'border-[#E5E5E5] bg-white hover:bg-slate-50'
                            }`}
                          >
                            <img src={thumbUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
                            <span className="mt-1.5 text-xs font-extrabold text-slate-800">
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-3 font-heading text-base font-extrabold text-slate-800">
                      Màu lông
                    </h3>
                    <div className="flex flex-wrap gap-3">
                      {CAT_FUR_COLORS.map((c) => {
                        const active = config.furColor === c.hex;
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            title={c.label}
                            aria-label={c.label}
                            onClick={() => patch({ furColor: c.hex })}
                            className={`h-11 w-11 cursor-pointer rounded-2xl border-2 transition hover:scale-105 ${
                              active
                                ? 'scale-105 border-[#1CB0F6] ring-3 ring-[#1CB0F6]/30'
                                : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'eyes' && (
                <div className="space-y-5">
                  <div>
                    <h3 className="mb-3 font-heading text-base font-extrabold text-slate-800">
                      Biểu cảm mắt
                    </h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {CAT_EYE_STYLES.map((opt) => {
                        const active = config.eyeStyle === opt.id;
                        const thumbUrl = catAvatarToDataUrl({ ...config, eyeStyle: opt.id });
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => patch({ eyeStyle: opt.id })}
                            className={`flex cursor-pointer flex-col items-center rounded-2xl border-2 p-2.5 transition ${
                              active
                                ? 'border-[#1CB0F6] bg-[#DDF4FF]/60 ring-2 ring-[#1CB0F6]/25'
                                : 'border-[#E5E5E5] bg-white hover:bg-slate-50'
                            }`}
                          >
                            <img src={thumbUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
                            <span className="mt-1.5 text-xs font-extrabold text-slate-800">
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-3 font-heading text-base font-extrabold text-slate-800">
                      Màu mắt
                    </h3>
                    <div className="flex flex-wrap gap-3">
                      {CAT_EYE_COLORS.map((c) => {
                        const active = config.eyeColor === c.hex;
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            title={c.label}
                            aria-label={c.label}
                            onClick={() => patch({ eyeColor: c.hex })}
                            className={`h-11 w-11 cursor-pointer rounded-full border-2 transition hover:scale-105 ${
                              active
                                ? 'scale-105 border-[#1CB0F6] ring-3 ring-[#1CB0F6]/30'
                                : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'accessory' && (
                <div>
                  <h3 className="mb-3 font-heading text-base font-extrabold text-slate-800">
                    Kính &amp; Phụ kiện
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {CAT_ACCESSORY_OPTIONS.map((opt) => {
                      const active = config.accessory === opt.id;
                      const thumbUrl = catAvatarToDataUrl({ ...config, accessory: opt.id });
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patch({ accessory: opt.id })}
                          className={`flex cursor-pointer flex-col items-center rounded-2xl border-2 p-2.5 transition ${
                            active
                              ? 'border-[#1CB0F6] bg-[#DDF4FF]/60 ring-2 ring-[#1CB0F6]/25'
                              : 'border-[#E5E5E5] bg-white hover:bg-slate-50'
                          }`}
                        >
                          <img src={thumbUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
                          <span className="mt-1.5 text-xs font-extrabold text-slate-800">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'background' && (
                <div>
                  <h3 className="mb-3 font-heading text-base font-extrabold text-slate-800">
                    Màu nền
                  </h3>
                  <div className="grid grid-cols-4 gap-3">
                    {CAT_BG_COLORS.map((c) => {
                      const active = config.bgColor === c.hex;
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => patch({ bgColor: c.hex })}
                          className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 p-2.5 transition ${
                            active
                              ? 'border-[#1CB0F6] bg-[#DDF4FF]/40 ring-2 ring-[#1CB0F6]/25'
                              : 'border-[#E5E5E5] bg-white hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className="h-10 w-10 rounded-full border border-slate-200"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span className="text-[11px] font-bold text-slate-700">{c.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t-2 border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="duo-btn-ghost cursor-pointer rounded-2xl px-5 py-2.5 text-sm font-extrabold"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => onSave(previewUrl)}
            className="duo-btn-green cursor-pointer rounded-2xl px-6 py-2.5 text-sm font-extrabold"
          >
            Lưu ảnh đại diện
          </button>
        </div>
      </div>
    </div>
  );
}
