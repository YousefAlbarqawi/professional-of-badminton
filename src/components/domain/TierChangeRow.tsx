/**
 * One row of 15.8 section 2's "change history". BUILD-SPEC 15.8.
 *
 * The sentence form ("Changed from X to Y") rather than an arrow glyph is
 * `admin.balance.preview`'s own choice, reused here for the same reason: an
 * arrow does not flip correctly in Arabic, and a translated sentence reads
 * right in both directions without a manual RTL fix.
 */
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Text } from '@/components/primitives';
import { tierLabelKey, type Tier } from '@/lib/tiers';
import { formatSessionDate } from '@/lib/time';
import { useTheme } from '@/theme';

export interface TierChangeRowProps {
  fromTier: Tier | null;
  toTier: Tier | null;
  actorName: string | null;
  createdAt: Date;
  /** 15.8's *Remove*, on the coach's profile view only. Hides the row. */
  onRemove?: (() => void) | undefined;
  testID?: string | undefined;
}

export const TierChangeRow: React.FC<TierChangeRowProps> = ({
  fromTier,
  toTier,
  actorName,
  createdAt,
  onRemove,
  testID,
}) => {
  const { t } = useTranslation();
  const theme = useTheme();

  const label = (tier: Tier | null): string =>
    tier === null ? t('tiers.unrated') : t(tierLabelKey(tier));

  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: theme.spacing.sm,
        paddingVertical: theme.spacing.sm,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="small">
          {t('admin.profile.tier.historyChange', { from: label(fromTier), to: label(toTier) })}
        </Text>
        <Text variant="caption" tone="tertiary">
          {actorName === null
            ? formatSessionDate(createdAt, theme.locale)
            : t('admin.profile.tier.historyBy', {
                name: actorName,
                date: formatSessionDate(createdAt, theme.locale),
              })}
        </Text>
      </View>
      {onRemove === undefined ? null : (
        <Button
          label={t('common.remove')}
          onPress={onRemove}
          variant="ghost"
          {...(testID === undefined ? {} : { testID: `${testID}-remove` })}
        />
      )}
    </View>
  );
};

export default TierChangeRow;
