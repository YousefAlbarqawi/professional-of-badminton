/**
 * The way out of guest mode, from anywhere inside it. BUILD-SPEC 14.1a.
 *
 * Every guest screen has at least one control that ends in signing in, and
 * none of them can reach `SignIn` through their own navigator: the guest tabs
 * are nested inside the signed-out stack, and `SignIn` is a sibling of the
 * whole tab tree rather than a route within it. React Navigation resolves that
 * by walking up the tree when the current navigator does not know the route,
 * which is exactly what happens here — the hook exists so that the typing says
 * so once, instead of every screen casting its own navigation prop.
 */
import { useCallback } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';

import type { AuthStackParamList } from './types';

export interface GuestSignIn {
  goToSignIn: () => void;
  goToSignUp: () => void;
}

export function useGuestSignIn(): GuestSignIn {
  const navigation = useNavigation<NavigationProp<AuthStackParamList>>();

  const goToSignIn = useCallback((): void => navigation.navigate('SignIn'), [navigation]);
  const goToSignUp = useCallback((): void => navigation.navigate('SignUp'), [navigation]);

  return { goToSignIn, goToSignUp };
}
