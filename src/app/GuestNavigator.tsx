/**
 * The guest's tabs. BUILD-SPEC 14.1a.
 *
 * Deliberately 14.0's player tree, tab for tab, icon for icon, in the same
 * order: Schedule, My bookings, News, Profile. Signing in should change what
 * the app can do, not where things are — a guest who becomes a player finds
 * the same four tabs holding more, rather than a different app.
 *
 * What differs is inside them. Schedule is 14.6 and 14.7 with the account
 * parts removed; News is 14.11 reading the one relation the anonymous role may
 * select from; My bookings and Profile have nothing to show without an account
 * and say so, each offering the way to get one.
 *
 * This whole tree is a single screen of the signed-out stack, which is what
 * lets any screen inside it reach `SignIn`: the route is not in this navigator,
 * so React Navigation looks upward and finds it in the stack above. See
 * `useGuestSignIn`.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';

import { Icon, type IconName } from '@/components/primitives';
import { AnnouncementDetailScreen } from '@/screens/player/AnnouncementDetailScreen';
import { BrowseScheduleScreen } from '@/screens/auth/BrowseScheduleScreen';
import { BrowseSessionDetailScreen } from '@/screens/auth/BrowseSessionDetailScreen';
import { GuestAnnouncementsScreen } from '@/screens/auth/GuestAnnouncementsScreen';
import { GuestBookingsScreen } from '@/screens/auth/GuestBookingsScreen';
import { GuestProfileScreen } from '@/screens/auth/GuestProfileScreen';
import { colors } from '@/theme';

import { ScreenHeader } from './ScreenHeader';
import type {
  GuestAnnouncementsStackParamList,
  GuestBookingsStackParamList,
  GuestProfileStackParamList,
  GuestScheduleStackParamList,
  GuestTabParamList,
} from './types';

/** The player's icons, unchanged. 14.1a. */
const TAB_ICONS: Record<keyof GuestTabParamList, { active: IconName; inactive: IconName }> = {
  ScheduleTab: { active: 'calendar', inactive: 'calendar-outline' },
  MyBookingsTab: { active: 'bookmark', inactive: 'bookmark-outline' },
  Announcements: { active: 'megaphone', inactive: 'megaphone-outline' },
  ProfileTab: { active: 'person-circle', inactive: 'person-circle-outline' },
};

function makeTabBarIcon(
  tab: keyof GuestTabParamList,
): (props: { focused: boolean; color: string; size: number }) => React.ReactElement {
  function TabBarIcon({
    focused,
    color,
    size,
  }: {
    focused: boolean;
    color: string;
    size: number;
  }): React.ReactElement {
    return (
      <Icon
        name={focused ? TAB_ICONS[tab].active : TAB_ICONS[tab].inactive}
        color={color}
        size={size}
      />
    );
  }
  return TabBarIcon;
}

const Tabs = createBottomTabNavigator<GuestTabParamList>();
const ScheduleStack = createNativeStackNavigator<GuestScheduleStackParamList>();
const AnnouncementsStack = createNativeStackNavigator<GuestAnnouncementsStackParamList>();
const BookingsStack = createNativeStackNavigator<GuestBookingsStackParamList>();
const ProfileStack = createNativeStackNavigator<GuestProfileStackParamList>();

const stackScreenOptions = {
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors.textPrimary,
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.bg },
  headerBackButtonDisplayMode: 'minimal',
  header: (props: NativeStackHeaderProps) => <ScreenHeader {...props} />,
} as const;

const GuestScheduleNavigator: React.FC = () => {
  const { t } = useTranslation();

  return (
    <ScheduleStack.Navigator screenOptions={stackScreenOptions}>
      <ScheduleStack.Screen
        name="BrowseSchedule"
        component={BrowseScheduleScreen}
        options={{ title: t('schedule.title') }}
      />
      <ScheduleStack.Screen
        name="BrowseSessionDetail"
        component={BrowseSessionDetailScreen}
        options={{ title: t('session.title') }}
      />
    </ScheduleStack.Navigator>
  );
};

const GuestAnnouncementsNavigator: React.FC = () => {
  const { t } = useTranslation();

  return (
    <AnnouncementsStack.Navigator screenOptions={stackScreenOptions}>
      <AnnouncementsStack.Screen
        name="GuestAnnouncementList"
        component={GuestAnnouncementsScreen}
        options={{ title: t('announcements.title') }}
      />
      {/* The player's detail screen, which reads the guest relation when it is
          this route. See its own note. */}
      <AnnouncementsStack.Screen
        name="GuestAnnouncementDetail"
        component={AnnouncementDetailScreen}
        options={{ title: t('announcements.detailTitle') }}
      />
    </AnnouncementsStack.Navigator>
  );
};

/**
 * One screen, wrapped so it gets `ScreenHeader` like every other tab in the
 * app. Without the stack the bottom-tab navigator draws its own header, with a
 * title — which no other bar in this app has.
 */
const GuestBookingsNavigator: React.FC = () => {
  const { t } = useTranslation();

  return (
    <BookingsStack.Navigator screenOptions={stackScreenOptions}>
      <BookingsStack.Screen
        name="GuestBookings"
        component={GuestBookingsScreen}
        options={{ title: t('bookings.title') }}
      />
    </BookingsStack.Navigator>
  );
};

/** The same, for Profile. */
const GuestProfileNavigator: React.FC = () => {
  const { t } = useTranslation();

  return (
    <ProfileStack.Navigator screenOptions={stackScreenOptions}>
      <ProfileStack.Screen
        name="GuestProfile"
        component={GuestProfileScreen}
        options={{ title: t('profile.title') }}
      />
    </ProfileStack.Navigator>
  );
};

export const GuestNavigator: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Tabs.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.textPrimary,
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.bgElevated, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="ScheduleTab"
        component={GuestScheduleNavigator}
        options={{
          title: t('tabs.schedule'),
          headerShown: false,
          tabBarIcon: makeTabBarIcon('ScheduleTab'),
        }}
      />
      <Tabs.Screen
        name="MyBookingsTab"
        component={GuestBookingsNavigator}
        options={{
          title: t('tabs.bookings'),
          headerShown: false,
          tabBarIcon: makeTabBarIcon('MyBookingsTab'),
        }}
      />
      <Tabs.Screen
        name="Announcements"
        component={GuestAnnouncementsNavigator}
        options={{
          title: t('tabs.announcements'),
          headerShown: false,
          tabBarIcon: makeTabBarIcon('Announcements'),
        }}
      />
      <Tabs.Screen
        name="ProfileTab"
        component={GuestProfileNavigator}
        options={{
          title: t('tabs.profile'),
          headerShown: false,
          tabBarIcon: makeTabBarIcon('ProfileTab'),
        }}
      />
    </Tabs.Navigator>
  );
};

export default GuestNavigator;
