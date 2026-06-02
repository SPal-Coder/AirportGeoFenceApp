import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import HomeScreen from '../screens/HomeScreen';
import AirportStatusScreen from '../screens/AirportStatusScreen';
import TerminalDetailScreen from '../screens/TerminalDetailScreen';
import { AirportData, LocationData } from '../utils/geoutils';

export type RootStackParamList = {
  Home: undefined;
  AirportStatus: {
    location: LocationData;
  };
  TerminalDetail: {
    airport: AirportData;
    location: LocationData;
    airportDetectionStatus: 'inside' | 'uncertain';
  };
};

const Stack = createStackNavigator<RootStackParamList>();

export const AppNavigator = () => {
  return (
    <Stack.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerStyle: {
          backgroundColor: '#0F172A', // Slate-900 dark theme
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 1,
          borderBottomColor: '#1E293B', // Slate-800 border
        },
        headerTintColor: '#F8FAFC', // Slate-50 text
        headerTitleStyle: {
          fontWeight: 'bold',
          letterSpacing: 0.5,
        },
        cardStyle: { backgroundColor: '#090D16' }, // Premium deep dark blue background
      }}
    >
      <Stack.Screen
        name="Home"
        component={HomeScreen}
        options={{ title: 'Geofence Tracker' }}
      />
      <Stack.Screen
        name="AirportStatus"
        component={AirportStatusScreen}
        options={{ title: 'Airport Status' }}
      />
      <Stack.Screen
        name="TerminalDetail"
        component={TerminalDetailScreen}
        options={{ title: 'Terminal Details' }}
      />
    </Stack.Navigator>
  );
};
