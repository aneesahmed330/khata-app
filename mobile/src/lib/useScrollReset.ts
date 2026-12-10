import { useEffect, useRef } from 'react';
import { useNavigation, useScrollToTop } from '@react-navigation/native';

/** Tab root screens: back at the top whenever you return to the tab, and a
 *  tap on the already-active tab scrolls up too. */
export function useScrollReset<T>() {
  const ref = useRef<T>(null);
  const navigation = useNavigation();
  useScrollToTop(ref as any);
  useEffect(
    () =>
      navigation.addListener('blur', () => {
        const node: any = ref.current;
        if (node?.scrollTo) node.scrollTo({ y: 0, animated: false });
        else node?.getScrollResponder?.()?.scrollTo({ y: 0, animated: false });
      }),
    [navigation],
  );
  return ref;
}
