import { Phone, MessageSquare, Globe, X, ShieldAlert } from 'lucide-react';

interface CrisisSupportModalProps {
  open: boolean;
  onClose: () => void;
}

export function CrisisSupportModal({ open, onClose }: CrisisSupportModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#11181C]/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crisis-dialog-title"
    >
      <div className="bg-white border border-[#E2E7E5] rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-lg">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FDF2F2] border border-[#F5D0D0] flex items-center justify-center text-[#B42318] shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="crisis-dialog-title"
                className="font-editorial text-xl font-medium text-[#11181C]"
              >
                Immediate Crisis Support
              </h2>
              <p className="text-xs text-[#5B6864] mt-0.5">
                Free, confidential human support available 24/7
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close crisis support dialog"
            className="p-2 rounded-lg text-[#5B6864] hover:text-[#11181C] hover:bg-[#EEF1F0] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#3A4744] leading-relaxed mb-6">
          Haven is an AI reflection companion and cannot provide emergency medical care or crisis
          intervention. If you are feeling overwhelmed, unsafe, or thinking about hurting yourself,
          please connect with a trained person right now.
        </p>

        <div className="space-y-3 mb-6">
          <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#E2E7E5] flex items-start gap-3">
            <Phone className="w-4 h-4 text-[#1E5648] mt-1 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-[#11181C]">
                988 Suicide &amp; Crisis Lifeline (US &amp; Canada)
              </p>
              <p className="text-xs text-[#5B6864] mt-1">
                Call or text <span className="font-mono font-medium text-[#11181C]">988</span>{' '}
                anytime for free, confidential support.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#E2E7E5] flex items-start gap-3">
            <MessageSquare className="w-4 h-4 text-[#1E5648] mt-1 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-[#11181C]">Crisis Text Line</p>
              <p className="text-xs text-[#5B6864] mt-1">
                Text <span className="font-mono font-medium text-[#11181C]">HOME</span> to{' '}
                <span className="font-mono font-medium text-[#11181C]">741741</span> (US &amp;
                Canada) or <span className="font-mono font-medium text-[#11181C]">85258</span> (UK).
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#E2E7E5] flex items-start gap-3">
            <Globe className="w-4 h-4 text-[#1E5648] mt-1 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-[#11181C]">International Helplines</p>
              <p className="text-xs text-[#5B6864] mt-1">
                Visit{' '}
                <a
                  href="https://findahelpline.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-[#1E5648] hover:text-[#17473B]"
                >
                  findahelpline.com
                </a>{' '}
                to find local confidential support in your country, or call your local emergency
                services.
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] transition-colors"
          >
            Return to workspace
          </button>
        </div>
      </div>
    </div>
  );
}
