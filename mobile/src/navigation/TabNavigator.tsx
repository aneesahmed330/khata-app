import React from 'react';
import { View, Pressable } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CommonActions } from '@react-navigation/native';
import { useColorScheme } from 'nativewind';
import {
  House,
  ScrollText,
  Plus,
  HandCoins,
  LineChart,
  ChartNoAxesColumn,
  Settings2,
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
import { useAccent } from '../lib/accent';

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
        component={HomeScreen}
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
        component={HistoryScreen}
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

const LoansStack = createNativeStackNavigator();
function LoansStackScreen() {
  return (
    <LoansStack.Navigator screenOptions={{ animation: 'slide_from_right' }}>
      <LoansStack.Screen
        name="Loans"
        component={LoansScreen}
        options={{ headerShown: false }}
      />
      <LoansStack.Screen
        name="LoanDetail"
        component={LoanDetailScreen}
        options={{ title: 'Loan' }}
      />
    </LoansStack.Navigator>
  );
}

const InvestmentsStack = createNativeStackNavigator();
function InvestmentsStackScreen() {
  return (
    <InvestmentsStack.Navigator
      screenOptions={{ animation: 'slide_from_right' }}
    >
      <InvestmentsStack.Screen
        name="Investments"
        component={InvestmentsScreen}
        options={{ headerShown: false }}
      />
      <InvestmentsStack.Screen
        name="InvestmentDetail"
        component={InvestmentDetailScreen}
        options={{ title: 'Investment' }}
      />
      <InvestmentsStack.Screen
        name="NewInvestment"
        component={NewInvestmentScreen}
        options={{ title: 'New investment' }}
      />
    </InvestmentsStack.Navigator>
  );
}

const InsightsStack = createNativeStackNavigator();
function InsightsStackScreen() {
  return (
    <InsightsStack.Navigator
      screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
    >
      <InsightsStack.Screen name="Insights" component={InsightsScreen} />
    </InsightsStack.Navigator>
  );
}

const SettingsStack = createNativeStackNavigator();
function SettingsStackScreen() {
  return (
    <SettingsStack.Navigator screenOptions={{ animation: 'slide_from_right' }}>
      <SettingsStack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ headerShown: false }}
      />
      <SettingsStack.Screen
        name="Budgets"
        component={BudgetsScreen}
        options={{ title: 'Budgets' }}
      />
    </SettingsStack.Navigator>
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

// Same six-icon vocabulary as the web app's BottomNav.tsx (House/ScrollText/
// HandCoins/LineChart/ChartNoAxesColumn/Settings2 from lucide) plus Plus for
// Add — lucide-react-native ships the identical icon set, so this is a
// direct match, not an approximation.
const TAB_ICONS: Record<string, LucideIcon> = {
  HomeTab: House,
  HistoryTab: ScrollText,
  AddTab: Plus,
  LoansTab: HandCoins,
  InvestmentsTab: LineChart,
  InsightsTab: ChartNoAxesColumn,
  SettingsTab: Settings2,
};

const INACTIVE_LIGHT = '#a3a3a3';
const INACTIVE_DARK = '#71717a';

// A raised circular FAB in place of a normal tab item — same trick most
// finance apps use so "Add" reads as the primary action, not a 4th-among-7
// peer. tabBarButton fully replaces the pressable react-navigation renders
// for this one tab; onPress still comes from react-navigation itself, so
// tapping it navigates exactly like a normal tab would.
function AddFabButton({ onPress }: any) {
  const { color } = useAccent();
  return (
    <View className="flex-1 items-center">
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Add"
        style={{
          top: -18,
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.25,
          shadowRadius: 8,
          elevation: 6,
        }}
      >
        <Plus color="#fff" size={26} strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

export function TabNavigator() {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { color: accentColor } = useAccent();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: accentColor,
        tabBarInactiveTintColor: isDark ? INACTIVE_DARK : INACTIVE_LIGHT,
        tabBarStyle: {
          backgroundColor: isDark ? '#18181b' : '#ffffff',
          borderTopColor: isDark ? '#27272a' : '#e5e5e5',
        },
        tabBarIcon: ({ color, size }) => {
          const Icon = TAB_ICONS[route.name];
          return Icon ? <Icon color={color} size={size ?? 22} /> : null;
        },
      })}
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
        options={{ title: 'History' }}
        listeners={resetStackOnBlur}
      />
      <Tab.Screen
        name="LoansTab"
        component={LoansStackScreen}
        options={{ title: 'Loans' }}
        listeners={resetStackOnBlur}
      />
      <Tab.Screen
        name="AddTab"
        component={AddStackScreen}
        options={{
          title: 'Add',
          tabBarButton: props => <AddFabButton {...props} />,
        }}
        listeners={resetStackOnBlur}
      />
      <Tab.Screen
        name="InvestmentsTab"
        component={InvestmentsStackScreen}
        options={{ title: 'Invest' }}
        listeners={resetStackOnBlur}
      />
      <Tab.Screen
        name="InsightsTab"
        component={InsightsStackScreen}
        options={{ title: 'Insights' }}
      />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsStackScreen}
        listeners={resetStackOnBlur}
        options={{ title: 'Settings' }}
      />
    </Tab.Navigator>
  );
}
