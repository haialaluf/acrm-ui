import Ltr from "@/components/Ltr";
import NumberTile from "@/components/charts/NumberTile";
import { useIntegrations } from "@/hooks/useIntegrations";
import { useTranslation } from "@/hooks/useTranslation";
import { useValueFormatter } from "@/hooks/useValueFormatter";
import {
  RATE_CARD_CURRENCY,
  useWabaSpend,
  type SpendBreakdown,
} from "@/queries/useWabaSpend";
import type { WhatsAppOrganizationAddressExtra } from "@/supabase/client";
import { fill } from "@/utils/fill";
import { groupBy } from "@/utils/groups";
import Message from "./Message";

/** Meta's own names, in words that say which messages they are. */
const CATEGORIES: Record<string, string> = {
  marketing: "Marketing messages",
  utility: "Update messages",
  authentication: "Verification codes",
  service: "Replies in chats",
};

/** What is charged for in each category, the most expensive first. */
const charged = (breakdown: SpendBreakdown[]) =>
  [...groupBy(breakdown, ({ category }) => category)]
    .map(([category, rows]) => ({
      category,
      messages: rows.reduce(
        (n, r) => n + r.billable_messages - r.unpriced_messages,
        0,
      ),
      cost: rows.reduce((n, r) => n + Number(r.cost), 0),
    }))
    .filter(({ messages }) => messages > 0)
    .sort((a, b) => b.cost - a.cost);

function NumberCost({ address, days }: { address: string; days: number }) {
  const { translate: t } = useTranslation();
  const { data: spend, isLoading } = useWabaSpend(address, days);
  const money = useValueFormatter({
    type: "money",
    currency: RATE_CARD_CURRENCY,
  });

  if (isLoading) return <div className="h-[72px]" role="status" />;
  if (spend?.amount != null) {
    return (
      <NumberTile
        value={spend.amount}
        format={{ type: "money", currency: spend.currency }}
      >
        {t("The amount Meta reports for WhatsApp messages.")}
      </NumberTile>
    );
  }
  if (!spend?.estimate) {
    return <Message>{t("Could not load the numbers")}</Message>;
  }

  const { amount, unpriced_messages: unpriced, breakdown } = spend.estimate;
  const rows = charged(breakdown);
  return (
    <>
      <NumberTile
        // Nothing has a price: a zero would read as free.
        value={unpriced && !amount ? null : amount}
        format={{ type: "money", currency: RATE_CARD_CURRENCY }}
      >
        {t(
          "An estimate by the messages sent and Meta's price list, before VAT. The final charge is set by Meta.",
        )}
      </NumberTile>
      {rows.length > 0 && (
        <table className="w-full mt-[12px] text-[14px] leading-[20px]">
          <tbody>
            {rows.map(({ category, messages, cost }) => (
              <tr key={category} className="border-t border-border">
                <th
                  scope="row"
                  className="py-[8px] pe-[12px] text-start font-normal wrap-anywhere"
                >
                  {t(CATEGORIES[category] ?? category)}
                  <span className="block text-[12px] leading-[17px] text-muted-foreground">
                    {fill(t, "{n} charged messages", {
                      n: messages.toLocaleString(),
                    })}
                  </span>
                </th>
                <td className="py-[8px] text-end tabular-nums font-semibold">
                  {money.full(cost)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {unpriced > 0 && (
        <p className="m-0 mt-[8px] text-[12px] text-muted-foreground">
          {fill(
            t,
            "Not including {n} messages to countries with no price yet",
            {
              n: unpriced.toLocaleString(),
            },
          )}
        </p>
      )}
    </>
  );
}

/** What Meta charges for the messages of each WhatsApp number. */
export default function MetaCost({ days }: { days: number }) {
  const { translate: t } = useTranslation();
  const { whatsapp } = useIntegrations().allRows;

  if (!whatsapp.length) {
    return <Message>{t("No WhatsApp number connected")}</Message>;
  }
  if (whatsapp.length === 1) {
    return <NumberCost address={whatsapp[0].address} days={days} />;
  }
  return (
    <ul className="m-0 p-0 list-none">
      {whatsapp.map(({ address, extra }) => {
        const { verified_name, phone_number } = (extra ??
          {}) as WhatsAppOrganizationAddressExtra;
        return (
          <li
            key={address}
            className="py-[12px] first:pt-0 last:pb-0 not-first:border-t border-border"
          >
            <div className="mb-[4px] text-[13px] font-semibold wrap-anywhere">
              <Ltr>{verified_name || phone_number || address}</Ltr>
            </div>
            <NumberCost address={address} days={days} />
          </li>
        );
      })}
    </ul>
  );
}
