/**
 * The one assumption the whole of guest mode rests on. BUILD-SPEC 14.1a.
 *
 * Every sign-in prompt a guest can reach — the schedule footer, the session
 * detail, My bookings, Profile — calls `navigate('SignIn')` from inside the
 * guest tab tree. `SignIn` is not a route in that tree: it is a sibling of the
 * whole thing, up in the signed-out stack. The call works because React
 * Navigation walks upward when the current navigator does not know the route.
 *
 * That is a runtime behaviour, not a typed one, and if it were wrong every
 * one of those buttons would be inert with nothing to show for it — the exact
 * shape of defect that costs another App Review cycle. So this test builds the
 * real nesting out of real navigators (stack → tabs → stack, as the app has
 * it) and presses the button.
 */
import React from 'react';
import { Pressable, Text as RNText, View } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { renderWithProviders } from '@/test/renderWithProviders';

import { useGuestSignIn } from '../useGuestSignIn';

const SignInScreen: React.FC = () => (
  <View>
    <RNText>the sign in screen</RNText>
  </View>
);

/** Stands in for any guest screen: it only has to call the hook. */
const GuestLeaf: React.FC = () => {
  const { goToSignIn, goToSignUp } = useGuestSignIn();

  return (
    <View>
      <RNText>a guest tab</RNText>
      <Pressable onPress={goToSignIn} testID="leaf-sign-in">
        <RNText>sign in</RNText>
      </Pressable>
      <Pressable onPress={goToSignUp} testID="leaf-sign-up">
        <RNText>sign up</RNText>
      </Pressable>
    </View>
  );
};

const SignUpScreen: React.FC = () => (
  <View>
    <RNText>the sign up screen</RNText>
  </View>
);

const Tabs = createBottomTabNavigator();
const InnerStack = createNativeStackNavigator();
const OuterStack = createNativeStackNavigator();

/** The tab whose content is itself a stack, as Schedule and News are. */
const TabWithStack: React.FC = () => (
  <InnerStack.Navigator screenOptions={{ headerShown: false }}>
    <InnerStack.Screen name="Leaf" component={GuestLeaf} />
  </InnerStack.Navigator>
);

const GuestTabs: React.FC = () => (
  <Tabs.Navigator screenOptions={{ headerShown: false }}>
    <Tabs.Screen name="ScheduleTab" component={TabWithStack} />
  </Tabs.Navigator>
);

/** The signed-out stack: the guest tree is one screen of it, beside SignIn. */
const Tree: React.FC = () => (
  <OuterStack.Navigator screenOptions={{ headerShown: false }} initialRouteName="Guest">
    <OuterStack.Screen name="SignIn" component={SignInScreen} />
    <OuterStack.Screen name="SignUp" component={SignUpScreen} />
    <OuterStack.Screen name="Guest" component={GuestTabs} />
  </OuterStack.Navigator>
);

describe('reaching sign in from inside the guest tabs', () => {
  it('starts on the guest tree, two navigators deep', async () => {
    const screen = await renderWithProviders(<Tree />, { withNavigation: true });

    expect(screen.getByText('a guest tab')).toBeTruthy();
    expect(screen.queryByText('the sign in screen')).toBeNull();
  });

  it('resolves SignIn upward, out of the tab tree and into the stack above', async () => {
    const screen = await renderWithProviders(<Tree />, { withNavigation: true });

    await fireEvent.press(screen.getByTestId('leaf-sign-in'));

    expect(await screen.findByText('the sign in screen')).toBeTruthy();
  });

  it('does the same for create account', async () => {
    const screen = await renderWithProviders(<Tree />, { withNavigation: true });

    await fireEvent.press(screen.getByTestId('leaf-sign-up'));

    expect(await screen.findByText('the sign up screen')).toBeTruthy();
  });
});
