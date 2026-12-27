import { Link } from "react-router-dom";
import { useSession } from "../cloud/client";
import { cloudConfigured } from "../cloud/config";
import { useI18n } from "../i18n";

/** Prominent notice while this device keeps entries only for itself. */
export function AccountWarning() {
  const { t } = useI18n();
  const session = useSession();
  if (session || !cloudConfigured()) return null;
  return (
    <section className="warn-card" role="alert">
      <b>{t("acc.warnTitle")}</b>
      <span>{t("acc.warnText")}</span>
      <Link className="btn block" to="/settings/account">{t("acc.signIn")}</Link>
    </section>
  );
}
