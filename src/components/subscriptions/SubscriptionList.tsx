import { SubscriptionItem } from '@/components/subscriptions/SubscriptionItem';
import { ListGroup } from '@/components/ui/ListGroup';
import type { Locale, Subscription } from '@/types';

export type SubscriptionListProps = {
  items: Subscription[];
  locale: Locale;
  onItemPress: (subscription: Subscription) => void;
};

/** Aktif abonelikler: tek beyaz grup, satırlar arası ince çizgi (logo hizasından başlar). */
export function SubscriptionList({ items, locale, onItemPress }: SubscriptionListProps) {
  return (
    <ListGroup inset={74}>
      {items.map((sub) => (
        <SubscriptionItem key={sub.id} subscription={sub} locale={locale} onPress={() => onItemPress(sub)} />
      ))}
    </ListGroup>
  );
}
