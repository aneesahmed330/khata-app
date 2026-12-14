import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CommonActions } from '@react-navigation/native';
import { useColorScheme } from 'nativewind';
import {
  House,
  List,
  Plus,
  ChartColumn,
  Menu,
  type LucideIcon,
} from 'lucide-react-native';
import { HomeScreen } from '../screens/HomeScreen';
import { AccountDetailScreen } from '../screens/AccountDetailScreen';
import { AddScreen } from '../screens/AddScreen';
import { ManualEntryScreen } from '../screens/ManualEntryScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { TxnDetailScreen } from '../screens/TxnDetailScreen';
import { InsightsScreen } from '../screens/InsightsScreen';
import { LoansScreen } from '../screens/LoansScreen';
import { LoanDetailScreen } from '../screens/LoanDetailScreen';
import { InvestmentsScreen } from '../screens/InvestmentsScreen';
import { InvestmentDetailScreen } from '../screens/InvestmentDetailScreen';
import { NewInvestmentScreen } from '../screens/NewInvestmentScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { BudgetsScreen } from '../screens/BudgetsScreen';
import { NetWorthScreen } from '../screens/NetWorthScreen';
import { TagsScreen } from '../screens/TagsScreen';
import { TagDetailScreen } from '../screens/TagDetailScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { AccountsScreen } from '../screens/AccountsScreen';
import { CategoriesScreen } from '../screens/CategoriesScreen';
import { CategoryEditScreen } from '../screens/CategoryEditScreen';
import { useAccent } from '../lib/accent';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AppText as Text } from '../components/ui/AppText';
import { border, inactive, onTint, surface } from '../lib/colors';

// Screens without a native header scroll under the status bar; this opaque
// strip (grouped background) keeps the clock area clean like an iOS nav bar.
function withStatusBarBackdrop(Screen: React.ComponentType<any>) {
  return function ScreenWithBackdrop(props: any) {
    const insets = useSafeAreaInsets();
    return (
      <View style={{ flex: 1 }}>
        <Screen {...props} />
        <View
          pointerEvents="none"
          className="absolute inset-x-0 top-0 bg-grouped dark:bg-grouped-dark"
          style={{ height: insets.top }}
        />
      </View>
    );
  };
}

const HomeRoot = withStatusBarBackdrop(HomeScreen);
const HistoryRoot = withStatusBarBackdrop(HistoryScreen);
const InsightsRoot = withStatusBarBackdrop(InsightsScreen);
const MoreRoot = withStatusBarBackdrop(SettingsScreen);

// Each tab owns its own stack so a detail screen (e.g. LoanDetail) pushes on
// top of that tab's list without leaving the tab bar — same as the web app's
// /loans -> /loans/[id] nesting, just expressed as a stack instead of a URL.
// Screen-owning agents edit ONLY their leaf screen files (src/screens/*) —
// this file defines the STRUCTURE so no two agents ever need to touch it.
const HomeStack = createNativeStackNavigator();
function HomeStackScreen() {
  return (
    <HomeStack.Navigator screenOptions={{ animation: 'slide_from_right' }}>
      <HomeStack.Screen
        name="Home"
        component={HomeRoot}
        options={{ headerShown: false }}
      />
      <HomeStack.Screen
        name="AccountDetail"
        component={AccountDetailScreen}
        options={{ title: 'Account' }}
      />
    </HomeStack.Navigator>
  );
}

const AddStack = createNativeStackNavigator();
function AddStackScreen() {
  return (
    <AddStack.Navigator screenOptions={{ animation: 'slide_from_bottom' }}>
      <AddStack.Screen
        name="Add"
        component={AddScreen}
        options={{ headerShown: false }}
      />
      <AddStack.Screen
        name="ManualEntry"
        component={ManualEntryScreen}
        options={{ title: 'Add manually' }}
      />
    </AddStack.Navigator>
  );
}

const HistoryStack = createNativeStackNavigator();
function HistoryStackScreen() {
  return (
    <HistoryStack.Navigator screenOptions={{ animation: 'slide_from_right' }}>
      <HistoryStack.Screen
        name="History"
        component={HistoryRoot}
        options={{ headerShown: false }}
      />
      <HistoryStack.Screen
        name="TxnDetail"
        component={TxnDetailScreen}
        options={{ title: 'Entry' }}
      />
    </HistoryStack.Navigator>
  );
}

// "More" owns everything that isn't a daily tab: settings, accounts,
// loans, investments, budgets.
const MoreStack = createNativeStackNavigator();
function MoreStackScreen() {
  return (
    <MoreStack.Navigator screenOptions={{ animation: 'slide_from_right' }}>
      <MoreStack.Screen
        name="Settings"
        component={MoreRoot}
        options={{ headerShown: false }}
      />
      <MoreStack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'Profile' }}
      />
      <MoreStack.Screen
        name="Accounts"
        component={AccountsScreen}
        options={{ title: 'Accounts' }}
      />
      <MoreStack.Screen
        name="Categories"
        component={CategoriesScreen}
        options={{ title: 'Categories' }}
      />
      <MoreStack.Screen
        name="CategoryEdit"
        component={CategoryEditScreen}
        options={{ title: 'Category', presentation: 'modal' }}
      />
      <MoreStack.Screen
        name="Loans"
        component={LoansScreen}
        options={{ title: 'Loans' }}
      />
      <MoreStack.Screen
        name="LoanDetail"
        component={LoanDetailScreen}
        options={{ title: 'Loan' }}
      />
      <MoreStack.Screen
        name="Investments"
        component={InvestmentsScreen}
        options={{ title: 'Investments' }}
      />
      <MoreStack.Screen
        name="InvestmentDetail"
        component={InvestmentDetailScreen}
        options={{ title: 'Investment' }}
      />
      <MoreStack.Screen
        name="NewInvestment"
        component={NewInvestmentScreen}
        options={{ title: 'New investment', presentation: 'modal' }}
      />
      <MoreStack.Screen
        name="Budgets"
        component={BudgetsScreen}
        options={{ title: 'Budgets' }}
      />
      <MoreStack.Screen
        name="NetWorth"
        component={NetWorthScreen}
        options={{ title: 'Net worth' }}
      />
      <MoreStack.Screen
        name="Tags"
        component={TagsScreen}
        options={{ title: 'Tags' }}
      />
      <MoreStack.Screen
        name="TagDetail"
        component={TagDetailScreen}
        options={{ title: 'Tag' }}
      />
      <MoreStack.Screen
        name="AccountDetail"
        component={AccountDetailScreen}
        options={{ title: 'Account' }}
      />
    </MoreStack.Navigator>
  );
}

const InsightsStack = createNativeStackNavigator();
function InsightsStackScreen() {
  return (
    <InsightsStack.Navigator
      screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
    >
      <InsightsStack.Screen name="Insights" component={InsightsRoot} />
    </InsightsStack.Navigator>
  );
}

// Each tab's stack otherwise keeps whatever screen was left open (e.g. a
// pushed TxnDetail/edit form) the next time the tab is revisited — switch to
// Home and back to History and the edit form is still there instead of the
// list. Resetting that tab's nested stack to its root the moment it loses
// focus makes every tab always start fresh, like the web app's page reloads.
function resetStackOnBlur({ navigation, route }: any) {
  return {
    blur: () => {
      const state = navigation.getState();
      const tabRoute = state.routes.find((r: any) => r.key === route.key);
      const nestedState = tabRoute?.state;
      if (nestedState && nestedState.index > 0) {
        navigation.dispatch({
          ...CommonActions.reset({
            index: 0,
            routes: [nestedState.routes[0]],
          }),
          target: nestedState.key,
        });
      }
    },
  };
}

const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, LucideIcon> = {
  HomeTab: House,
  HistoryTab: List,
  InsightsTab: ChartColumn,
  MoreTab: Menu,
};

const TAB_LABELS: Record<string, string> = {
  HomeTab: 'Home',
  HistoryTab: 'Activity',
  AddTab: 'Add',
  InsightsTab: 'Insights',
  MoreTab: 'More',
};

// Custom bar so Add sits in line with the other tabs as a filled circle — the
// app's main action stays one obvious tap away without a raised FAB.
function KhataTabBar({ state, navigation, descriptors }: any) {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { color: accent } = useAccent();
  const focusedOptions = descriptors[state.routes[state.index].key].options;
  if (focusedOptions.tabBarStyle?.display === 'none') return null;

  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: surface(isDark),
        borderTopWidth: 0.5,
        borderTopColor: border(isDark),
        paddingBottom: Math.max(insets.bottom, 8),
        paddingTop: 8,
      }}
    >
      {state.routes.map((route: any, index: number) => {
        const focused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };
        const label = TAB_LABELS[route.name] ?? route.name;
        const isAdd = route.name === 'AddTab';
        const Icon = TAB_ICONS[route.name];
        const color = focused || isAdd ? accent : inactive(isDark);
        return (
          <AnimatedPressable
            key={route.key}
            onPress={onPress}
            accessibilityRole={isAdd ? 'button' : 'tab'}
            accessibilityState={isAdd ? undefined : { selected: focused }}
            accessibilityLabel={isAdd ? 'Add entry' : label}
            style={{ flex: 1, alignItems: 'center', minHeight: 44 }}
          >
            <View style={{ height: 28, alignItems: 'center', justifyContent: 'center' }}>
              {isAdd ? (
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Plus color={onTint(isDark)} size={20} strokeWidth={1.75} />
                </View>
              ) : Icon ? (
                <Icon color={color} size={24} strokeWidth={1.75} />
              ) : null}
            </View>
            <Text style={{ fontSize: 11, fontWeight: '500', marginTop: 4, color }}>{label}</Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

export function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={props => <KhataTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeStackScreen}
        options={{ title: 'Home' }}
        listeners={resetStackOnBlur}
      />
      <Tab.Screen
        name="HistoryTab"
        component={HistoryStackScreen}
        options={{ title: 'Activity' }}
        listeners={resetStackOnBlur}
      />
      <Tab.Screen
        name="AddTab"
        component={AddStackScreen}
        options={{ title: 'Add', tabBarStyle: { display: 'none' }, lazy: false }}
        listeners={resetStackOnBlur}
      />
      <Tab.Screen
        name="InsightsTab"
        component={InsightsStackScreen}
        options={{ title: 'Insights' }}
      />
      <Tab.Screen
        name="MoreTab"
        component={MoreStackScreen}
        options={{ title: 'More' }}
        listeners={resetStackOnBlur}
      />
    </Tab.Navigator>
  );
}
