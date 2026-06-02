import React, { useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { detectAirport, AirportData, AirportDetectionResult } from '../utils/geoutils';
import { fetchAirportsNearLocation } from '../services/overpassAirportService';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = StackScreenProps<RootStackParamList, 'AirportStatus'>;

const AirportStatusScreen: React.FC<Props> = ({ route, navigation }) => {
  const { location } = route.params;

  const [airports, setAirports] = useState<AirportData[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<'network' | 'cache' | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadAirportData = async () => {
      setDataLoading(true);
      setDataError(null);

      try {
        const result = await fetchAirportsNearLocation(
          location.latitude,
          location.longitude,
        );

        if (cancelled) {
          return;
        }

        setAirports(result.airports);
        setDataSource(result.source);
        if (result.airports.length === 0) {
          setDataError(
            'No airport boundaries found within 15 km on OpenStreetMap for this location.',
          );
        }
      } catch (err) {
        if (cancelled) {
          return;
        }
        setAirports([]);
        setDataSource(null);
        setDataError(
          err instanceof Error
            ? `Could not load airport data: ${err.message}. Check internet and try again.`
            : 'Could not load airport data. Check internet and try again.',
        );
      } finally {
        if (!cancelled) {
          setDataLoading(false);
        }
      }
    };

    loadAirportData();

    return () => {
      cancelled = true;
    };
  }, [location.latitude, location.longitude]);

  const detection: AirportDetectionResult = useMemo(() => {
    if (airports.length === 0) {
      return {
        status: 'outside',
        airport: null,
        nearestAirport: null,
        distanceToBoundary: Infinity,
      };
    }
    console.log('[AirportStatusScreen] Computing boundary checks...');
    const point: [number, number] = [location.latitude, location.longitude];
    return detectAirport(point, location.accuracy, airports);
  }, [location.latitude, location.longitude, location.accuracy, airports]);

  const handleNavigateToTerminal = () => {
    if (detection.airport) {
      navigation.navigate('TerminalDetail', {
        airport: detection.airport,
        location,
        airportDetectionStatus: detection.status === 'uncertain' ? 'uncertain' : 'inside',
      });
    }
  };

  const renderStatusCard = () => {
    switch (detection.status) {
      case 'inside':
        return (
          <View style={[styles.statusCard, styles.statusCardGreen]}>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, styles.badgeGreen]}>
                <Text style={styles.badgeText}>INSIDE BOUNDARY</Text>
              </View>
              <Text style={styles.badgeIcon}>✈️</Text>
            </View>
            <Text style={styles.airportName}>{detection.airport?.name}</Text>
            <View style={styles.airportDetails}>
              <View style={styles.detailCol}>
                <Text style={styles.detailLabel}>IATA CODE</Text>
                <Text style={styles.detailVal}>{detection.airport?.iata}</Text>
              </View>
              <View style={styles.detailCol}>
                <Text style={styles.detailLabel}>CITY</Text>
                <Text style={styles.detailVal}>{detection.airport?.city}</Text>
              </View>
            </View>
          </View>
        );

      case 'uncertain':
        return (
          <View style={[styles.statusCard, styles.statusCardOrange]}>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, styles.badgeOrange]}>
                <Text style={styles.badgeText}>UNCERTAIN BOUNDARY</Text>
              </View>
              <Text style={styles.badgeIcon}>⚠️</Text>
            </View>
            <Text style={styles.airportName}>{detection.airport?.name}</Text>
            <Text style={styles.uncertainText}>
              Your position is very close to the airport boundary. Due to your current GPS
              accuracy of <Text style={styles.bold}>{location.accuracy.toFixed(1)}m</Text>, we
              cannot confidently verify if you are inside or outside.
            </Text>
            <View style={styles.distanceLabelRow}>
              <Text style={styles.detailLabel}>DISTANCE TO BOUNDARY</Text>
              <Text style={[styles.detailVal, styles.textOrange]}>
                {detection.distanceToBoundary.toFixed(1)} meters
              </Text>
            </View>
          </View>
        );

      case 'outside':
      default:
        return (
          <View style={[styles.statusCard, styles.statusCardRed]}>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, styles.badgeRed]}>
                <Text style={styles.badgeText}>OUTSIDE AIRPORTS</Text>
              </View>
              <Text style={styles.badgeIcon}>❌</Text>
            </View>
            <Text style={styles.airportName}>Not at an Airport</Text>
            <Text style={styles.outsideText}>
              Your coordinates are outside the airport boundary polygon. The GPS point must
              fall inside the mapped perimeter — being near the city or airport area is not
              enough.
            </Text>
            {detection.nearestAirport ? (
              <View style={styles.nearbyAirportBox}>
                <Text style={styles.detailLabel}>NEAREST AIRPORT (OSM)</Text>
                <Text style={styles.nearbyAirportName}>{detection.nearestAirport.name}</Text>
                <Text style={styles.nearbyAirportMeta}>
                  {detection.nearestAirport.iata} · {detection.nearestAirport.city}
                </Text>
              </View>
            ) : null}
            <View style={styles.distanceLabelRow}>
              <Text style={styles.detailLabel}>DISTANCE TO BOUNDARY</Text>
              <Text style={styles.detailVal}>
                {detection.distanceToBoundary > 50000
                  ? `Over ${(detection.distanceToBoundary / 1000).toFixed(0)} km away`
                  : `${(detection.distanceToBoundary / 1000).toFixed(2)} km (${detection.distanceToBoundary.toFixed(0)} m)`}
              </Text>
            </View>
          </View>
        );
    }
  };

  if (dataLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6366F1" />
          <Text style={styles.loadingText}>Loading airport boundaries from OpenStreetMap…</Text>
          <Text style={styles.loadingSubtext}>
            Querying polygons near {location.latitude.toFixed(4)}, {location.longitude.toFixed(4)}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerBlock}>
          <Text style={styles.headerTitle}>LOCATION DATA FROM HOME</Text>
          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>COORDINATES</Text>
              <Text style={styles.infoVal}>
                {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
              </Text>
            </View>
            <View style={[styles.infoItem, { alignItems: 'flex-end' }]}>
              <Text style={styles.infoLabel}>GPS ACCURACY</Text>
              <Text style={styles.infoVal}>±{location.accuracy.toFixed(1)}m</Text>
            </View>
          </View>
        </View>

        <View style={styles.dataSourceBanner}>
          <Text style={styles.dataSourceTitle}>BOUNDARY DATA SOURCE</Text>
          <Text style={styles.dataSourceText}>
            {dataSource === 'network'
              ? 'OpenStreetMap (Overpass API) — live fetch'
              : dataSource === 'cache'
                ? 'OpenStreetMap (Overpass API) — cached'
                : 'Not loaded'}
          </Text>
          <Text style={styles.dataSourceMeta}>
            {airports.length} airport polygon(s) loaded for this region
          </Text>
          {dataError ? <Text style={styles.dataSourceWarning}>{dataError}</Text> : null}
        </View>

        {renderStatusCard()}

        <View style={styles.buttonContainer}>
          {(detection.status === 'inside' || detection.status === 'uncertain') && (
            <TouchableOpacity style={styles.primaryButton} onPress={handleNavigateToTerminal}>
              <Text style={styles.primaryButtonText}>View Terminal Details ➔</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.secondaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.secondaryButtonText}>Back to GPS Info</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090D16',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    color: '#E2E8F0',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 20,
    textAlign: 'center',
  },
  loadingSubtext: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
    fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace',
  },
  scrollContent: {
    padding: 20,
  },
  headerBlock: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 20,
  },
  headerTitle: {
    color: '#6366F1',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  infoItem: {
    flex: 1,
  },
  infoLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
  },
  infoVal: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace',
  },
  dataSourceBanner: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 16,
  },
  dataSourceTitle: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  dataSourceText: {
    color: '#A5B4FC',
    fontSize: 13,
    fontWeight: '600',
  },
  dataSourceMeta: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 4,
  },
  dataSourceWarning: {
    color: '#F59E0B',
    fontSize: 11,
    marginTop: 8,
    lineHeight: 16,
  },
  statusCard: {
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    marginBottom: 24,
  },
  statusCardGreen: {
    backgroundColor: 'rgba(16, 185, 129, 0.05)',
    borderColor: '#10B981',
  },
  statusCardOrange: {
    backgroundColor: 'rgba(245, 158, 11, 0.05)',
    borderColor: '#F59E0B',
  },
  statusCardRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.05)',
    borderColor: '#EF4444',
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeGreen: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  badgeOrange: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
  },
  badgeRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#FFFFFF',
  },
  badgeIcon: {
    fontSize: 24,
  },
  airportName: {
    color: '#F8FAFC',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  airportDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#090D16',
    borderRadius: 10,
    padding: 14,
  },
  detailCol: {
    flex: 1,
  },
  detailLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
  },
  detailVal: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
  },
  uncertainText: {
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 16,
  },
  bold: {
    fontWeight: 'bold',
    color: '#F8FAFC',
  },
  distanceLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#090D16',
    borderRadius: 10,
    padding: 14,
  },
  textOrange: {
    color: '#F59E0B',
  },
  outsideText: {
    color: '#94A3B8',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  nearbyAirportBox: {
    backgroundColor: '#090D16',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  nearbyAirportName: {
    color: '#E2E8F0',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  nearbyAirportMeta: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 2,
  },
  buttonContainer: {
    gap: 12,
  },
  primaryButton: {
    backgroundColor: '#6366F1',
    borderRadius: 12,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  secondaryButton: {
    backgroundColor: 'transparent',
    borderRadius: 12,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryButtonText: {
    color: '#94A3B8',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default AirportStatusScreen;
