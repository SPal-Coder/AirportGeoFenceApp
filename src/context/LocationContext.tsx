import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import { LocationData } from '../utils/geoutils';

export interface LocationContextType {
  location: LocationData | null;
  history: LocationData[];
  permissionGranted: 'granted' | 'denied' | 'pending';
  error: string | null;
  requestPermission: () => Promise<void>;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [location, setLocation] = useState<LocationData | null>(null);
  const [history, setHistory] = useState<LocationData[]>([]);
  const [permissionGranted, setPermissionGranted] = useState<'granted' | 'denied' | 'pending'>('pending');
  const [error, setError] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);

  const startWatchingLocation = () => {
    if (watchIdRef.current !== null) {
      console.log('Location watch already running.');
      return;
    }

    console.log('Starting continuous location watch...');
    const watchId = Geolocation.watchPosition(
      (position) => {
        const data: LocationData = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp
        };

        setLocation(data);
        setError(null);

        // Keep last 10 fixes in history
        setHistory((prevHistory) => {
          // Avoid duplicate updates based on identical timestamp
          if (prevHistory.length > 0 && prevHistory[0].timestamp === data.timestamp) {
            return prevHistory;
          }
          const updated = [data, ...prevHistory];
          return updated.slice(0, 10);
        });
      },
      (err) => {
        console.error('Location watch error:', err);
        setError(`Location error: ${err.message} (Code ${err.code})`);
      },
      {
        enableHighAccuracy: true,
        distanceFilter: 0,
        interval: 1000,
        fastestInterval: 500
      }
    );

    watchIdRef.current = watchId;
  };

  const stopWatchingLocation = () => {
    if (watchIdRef.current !== null) {
      console.log('Stopping location watch...');
      Geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const requestPermission = async () => {
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Location Permission Required',
            message: 'This app needs access to your location to determine if you are inside an airport and find your terminal.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK'
          }
        );

        if (granted === PermissionsAndroid.RESULTS.GRANTED) {
          setPermissionGranted('granted');
          setError(null);
          startWatchingLocation();
        } else {
          setPermissionGranted('denied');
          setError('Location permission was denied. Please enable it in Settings.');
        }
      } else {
        // iOS or other platforms
        const auth = await Geolocation.requestAuthorization('whenInUse');
        if (auth === 'granted') {
          setPermissionGranted('granted');
          setError(null);
          startWatchingLocation();
        } else {
          setPermissionGranted('denied');
          setError('Location permission was denied. Please enable it in Settings.');
        }
      }
    } catch (err: unknown) {
      console.error('Permission request error:', err);
      setError('An error occurred while requesting permission.');
      setPermissionGranted('denied');
    }
  };

  useEffect(() => {
    // Attempt permission request on mount (R1 requirement)
    requestPermission();

    return () => {
      // Clean up the location watch subscription when context unmounts
      stopWatchingLocation();
    };
  }, []);

  return (
    <LocationContext.Provider value={{ location, history, permissionGranted, error, requestPermission }}>
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = (): LocationContextType => {
  const context = useContext(LocationContext);
  if (context === undefined) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return context;
};
