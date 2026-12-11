// App.js
import React from 'react';
import {NavigationContainer} from '@react-navigation/native';
import {
  createStackNavigator,
  CardStyleInterpolators,
} from '@react-navigation/stack';
import {Provider} from 'react-redux';
import {store} from './src/store';
import LoginScreen from './src/screens/login-screen';
import MainTabNavigator from './src/screens/main-tab-navigator';
import {DarkThemeCustom, LightTheme} from './src/utils/theme';
import {Easing, Platform, useColorScheme} from 'react-native';
import CategoryItemsScreen from './src/screens/category-item-screen';
import CartScreen from './src/screens/cart-screen';
import CartLoader from './src/components/cart-loader';
import ProfileScreen from './src/screens/profile-screen';
import OrderHistoryScreen from './src/screens/order-history-screen';
import ChecklistSelectionScreen from './src/screens/ChecklistSelectionScreen';
import ChecklistFormScreen from './src/screens/ChecklistFormScreen';
import ChecklistHistoryScreen from './src/screens/ChecklistHistoryScreen';
import Toast from 'react-native-toast-message';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';

const Stack = createStackNavigator();

const smoothStackScreenOptions = {
  headerShown: false,
  gestureEnabled: Platform.OS === 'ios',
  gestureDirection: 'horizontal',
  gestureResponseDistance: 28,
  cardStyleInterpolator:
    Platform.OS === 'ios'
      ? CardStyleInterpolators.forHorizontalIOS
      : CardStyleInterpolators.forFadeFromBottomAndroid,
  cardOverlayEnabled: Platform.OS === 'ios',
  cardShadowEnabled: false,
  cardStyle: {backgroundColor: '#FAF7EA'},
  transitionSpec: {
    open: {
      animation: 'timing',
      config: {
        duration: Platform.OS === 'ios' ? 220 : 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      },
    },
    close: {
      animation: 'timing',
      config: {
        duration: Platform.OS === 'ios' ? 200 : 140,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      },
    },
  },
};

export default function App() {
  const scheme = useColorScheme();

  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <SafeAreaProvider>
        <Provider store={store}>
          {/* <CartLoader /> */}
          <NavigationContainer
            theme={scheme === 'dark' ? DarkThemeCustom : LightTheme}>
            <Stack.Navigator
              initialRouteName="Login"
              detachInactiveScreens={Platform.OS === 'android'}
              screenOptions={smoothStackScreenOptions}>
              <Stack.Screen
                name="Login"
                component={LoginScreen}
                options={{headerShown: false}}
              />
              <Stack.Screen
                name="MainTabNavigator"
                component={MainTabNavigator}
                options={{headerShown: false}}
              />
              <Stack.Screen
                name="CategoryItemsScreen"
                component={CategoryItemsScreen}
                options={{headerShown: false}}
              />
              <Stack.Screen
                name="CartScreen"
                component={CartScreen}
                options={{headerShown: false}}
              />
              <Stack.Screen
                name="ProfileScreen"
                component={ProfileScreen}
                options={{
                  title: 'My Profile', // Set the text you want to display in the header
                  headerStyle: {
                    backgroundColor: '#FFFFFF', // White background for the header
                  },
                  headerTintColor: '#D32F2F', // Red text color for the header
                  headerTitleStyle: {
                    fontWeight: 'bold', // Optional: Bold text for the header title
                  },
                  headerShown: false,
                }}
              />
              <Stack.Screen
                name="OrderHistoryScreen"
                component={OrderHistoryScreen}
                options={{
                  title: 'History',
                }}
              />
              <Stack.Screen
                name="ChecklistSelectionScreen"
                component={ChecklistSelectionScreen}
                options={{headerShown: false}}
              />
              <Stack.Screen
                name="ChecklistFormScreen"
                component={ChecklistFormScreen}
                options={{headerShown: false}}
              />
              <Stack.Screen
                name="ChecklistHistoryScreen"
                component={ChecklistHistoryScreen}
                options={{headerShown: false}}
              />
            </Stack.Navigator>
          </NavigationContainer>
          <Toast />
        </Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
