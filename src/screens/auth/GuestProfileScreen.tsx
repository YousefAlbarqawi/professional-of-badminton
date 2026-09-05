/**
 * Profile, in guest mode. BUILD-SPEC 14.1a.
 *
 * 14.12 without an account: there is no name, email or phone to show, no
 * notification state to report (a guest has no device token registered against
 * anybody), no subscriptions and nothing to delete. What is left is the one
 * setting that is genuinely device-level — the language — and the two ways to
 * stop being a guest.
 *
 * The language control is the welcome screen's toggle rather than 14.12's
 * picker sheet. Two languages, one tap, and the guest tree has no sheet
 * machinery in it otherwise.
 */
import React from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, Text, WhatsAppButton } from '@/components/primitives';
import { useChangeLanguage } from '@/i18n/useChangeLanguage';
import { useTheme } from '@/theme';
import { useGuestSignIn } from '@/app/useGuestSignIn';

export const GuestProfileScreen: React.FC = () => {
  const { t } = useTranslation();
  const theme = useTheme();
  const { changeLanguage, current } = useChangeLanguage();
  const { goToSignIn, goToSignUp } = useGuestSignIn();

  const toggleLanguage = React.useCallback(
    (): void => changeLanguage(current === 'ar' ? 'en' : 'ar'),
    [changeLanguage, current],
  );

  return (
    <ScrollView
      testID="guest-profile"
      style={{ backgroundColor: theme.colors.bg }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
    >
      <Card testID="guest-profile-account">
        <Text variant="heading">{t('browse.guestTitle')}</Text>
        <Text variant="body" tone="secondary" testID="guest-profile-body">
          {t('browse.guestBody')}
        </Text>

        <View style={{ gap: theme.spacing.sm, paddingTop: theme.spacing.sm }}>
          <Button
            label={t('auth.signIn')}
            onPress={goToSignIn}
            isFullWidth
            testID="guest-profile-sign-in"
          />
          <Button
            label={t('auth.signUp')}
            onPress={goToSignUp}
            variant="secondary"
            isFullWidth
            testID="guest-profile-sign-up"
          />
        </View>
      </Card>

      <Card testID="guest-profile-language">
        <Text variant="heading">{t('language.label')}</Text>
        <Text variant="body" tone="secondary" testID="guest-profile-language-current">
          {t(current === 'ar' ? 'language.arabic' : 'language.english')}
        </Text>
        <Button
          label={current === 'ar' ? t('language.english') : t('language.arabic')}
          onPress={toggleLanguage}
          variant="secondary"
          isFullWidth
          testID="guest-profile-language-toggle"
        />
      </Card>

      <WhatsAppButton />
    </ScrollView>
  );
};

export default GuestProfileScreen;
