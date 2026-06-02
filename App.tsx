import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { LocationProvider } from './src/context/LocationContext';
import { AppNavigator } from './src/navigation/AppNavigator';

const App = () => {
  return (
    <SafeAreaProvider>
      <LocationProvider>
        <NavigationContainer>
          <AppNavigator />
        </NavigationContainer>
      </LocationProvider>
    </SafeAreaProvider>
  );
};

export default App;
