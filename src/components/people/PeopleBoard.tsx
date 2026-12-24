import { useEffect, useEffectEvent, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import Avatar, { avatarHue } from "@/components/Avatar";
import { BoardCard, BoardColumn } from "@/components/leads/LeadBoard";
import { AttemptDots, maxAttemptsOf } from "@/components/leads/LeadBits";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import type { LeadFlow } from "@/supabase/client";
import {
  contactDisplayAddress,
  contactPicture,
} from "@/utils/ContactAddressUtils";
import { nameInitials } from "@/utils/FormatUtils";
import {
  columnField,
  fieldText,
  type PeopleColumn,
  type Person,
} from "@/utils/people";
import PersonNext from "./PersonNext";

const CARD_HEIGHT = 74;
const DETAIL_HEIGHT = 20;
const CARD_GAP = 6;

/** Only the cards in view are mounted: a column can hold everyone. */
function ColumnCards({
  people,
  flow,
  activeId,
  onOpen,
}: {
  people: Person[];
  flow: LeadFlow;
  activeId: string | null;
  onOpen: (id: string) => void;
}) {
  const { translate: t } = useTranslation();
  const { money } = useWorkspace();
  const scroller = useRef<HTMLDivElement>(null);
  const field = columnField(flow);
  const detailOf = (p: Person) => field && fieldText(p, field, money);

  const virtualizer = useVirtualizer({
    count: people.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) =>
      CARD_HEIGHT + (detailOf(people[i]) ? DETAIL_HEIGHT : 0) + CARD_GAP,
    getItemKey: (i) => people[i].id,
    overscan: 6,
  });
  // Outside the JSX, as in `ContactList`: the React Compiler would otherwise
  // keep the first window of cards forever.
  const items = virtualizer.getVirtualItems();

  const heights = people.map((p) => (detailOf(p) ? 1 : 0)).join("");
  useEffect(() => {
    virtualizer.measure();
  }, [heights, virtualizer]);

  const activeIndex = people.findIndex((p) => p.id === activeId);
  const scrollToActive = useEffectEvent(() => {
    if (activeIndex < 0) return;
    virtualizer.scrollToIndex(activeIndex);
    scroller.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  useEffect(() => {
    // Opening a card narrows the board, which is only measured by next frame.
    const frame = requestAnimationFrame(() => scrollToActive());
    return () => cancelAnimationFrame(frame);
  }, [activeId]);

  return (
    <div
      ref={scroller}
      className="grow min-h-0 overflow-y-auto px-[8px] pb-[8px]"
    >
      <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {items.map((item) => {
          const person = people[item.index];
          const { contact, lead } = person;
          return (
            <div
              key={item.key}
              className="absolute top-0 inset-x-0"
              style={{
                height: item.size - CARD_GAP,
                transform: `translateY(${item.start}px)`,
              }}
            >
              <BoardCard
                id={person.id}
                avatar={
                  <Avatar
                    src={contactPicture(contact)}
                    fallback={nameInitials(contact.name ?? "") || "?"}
                    size={26}
                    hue={contact.name ? avatarHue(contact.id) : null}
                    className="shrink-0 text-[11px] bg-muted text-muted-foreground"
                  />
                }
                name={contact.name || t("No name")}
                mark={
                  lead && (
                    <AttemptDots
                      n={lead.pipeline.attempts}
                      max={maxAttemptsOf(flow)}
                    />
                  )
                }
                next={
                  person.stage || person.inCare ? (
                    <PersonNext person={person} />
                  ) : (
                    (contactDisplayAddress(contact) ?? t("No address"))
                  )
                }
                detail={
                  detailOf(person) && `${field!.label}: ${detailOf(person)}`
                }
                isActive={person.id === activeId}
                onOpen={() => onOpen(person.id)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The people of the page as columns, one for each stage. */
export default function PeopleBoard({
  columns,
  isOpen,
  onToggle,
  flow,
  activeId,
  onOpen,
  onMove,
}: {
  columns: PeopleColumn[];
  isOpen: (column: PeopleColumn) => boolean;
  onToggle: (column: PeopleColumn) => void;
  flow: LeadFlow;
  activeId: string | null;
  onOpen: (id: string) => void;
  onMove: (id: string, stageId: string) => void;
}) {
  const { translate: t } = useTranslation();

  return (
    <div className="grow min-h-0 flex gap-[12px] px-[20px] pt-[2px] pb-[16px] overflow-x-auto snap-x scroll-px-[20px] md:snap-none">
      {columns.map((column) => {
        const { id, stage, people } = column;
        return (
          <BoardColumn
            key={id}
            stage={stage}
            name={stage?.name ?? t("No stage")}
            count={people.length}
            onDropCard={stage ? (personId) => onMove(personId, id) : undefined}
            isOpen={isOpen(column)}
            onOpen={() => onToggle(column)}
            onClose={column.isActive ? undefined : () => onToggle(column)}
          >
            <ColumnCards
              people={people}
              flow={flow}
              activeId={activeId}
              onOpen={onOpen}
            />
          </BoardColumn>
        );
      })}
    </div>
  );
}
