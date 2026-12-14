import { useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GToast, GToastTitle, useGToast } from "@/components/ui/gluestack";
import { useLocale } from "@/i18n";
import { useToastBus } from "@/lib/notify";
import { useAppScheme } from "@/store/theme";

/**
 * Renders toast-bus requests (see `src/lib/notify.ts`) at the TOP of the
 * screen with gluestack's toast — the same look as the food add/edit
 * toasts (`placement: "top"`, card background, status-bar margin).
 * Mounted once in the root layout; non-React code fires toasts via
 * `notify(key, detail)`.
 */
export function ToastBridge() {
  const toast = useGToast();
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const dark = useAppScheme() === "dark";
  const req = useToastBus((s) => s.current);

  useEffect(() => {
    if (!req) return;
    toast.show({
      placement: "top",
      duration: 3200,
      render: () => (
        <GToast
          style={{
            backgroundColor: dark ? "#171717" : "#FFFFFF",
            borderColor: dark ? "#2E2E2E" : "#E5E5E5",
            borderWidth: 1,
            // keep the top toast clear of the status bar (same as the
            // food pattern's toastCard)
            marginTop: insets.top + 4,
          }}
        >
          <GToastTitle
            style={{ color: dark ? "#FAFAFA" : "#0A0A0A" }}
          >
            {t(req.key)}
            {req.detail ? ` (${req.detail})` : ""}
          </GToastTitle>
        </GToast>
      ),
    });
  }, [req?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
