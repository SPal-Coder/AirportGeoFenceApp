import React, { useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Platform,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { detectTerminal } from '../utils/geoutils';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = StackScreenProps<RootStackParamList, 'TerminalDetail'>;

const TerminalDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const { airport, location, airportDetectionStatus } = route.params;
  const { name: airportName, iata, city, terminals } = airport;

  const terminalResult = useMemo(() => {
    console.log('[TerminalDetailScreen] Computing terminal geofencing...');
    const point: [number, number] = [location.latitude, location.longitude];
    return detectTerminal(point, location.accuracy, terminals);
  }, [location.latitude, location.longitude, location.accuracy, terminals]);

  const renderTerminalCard = () => {
    const { status, primaryTerminal, overlappingTerminals } = terminalResult;

    switch (status) {
      case 'inside':
        return (
          <View style={[styles.card, styles.cardGreen]}>
            <Text style={styles.cardHeader}>CURRENT ZONE</Text>
            <Text style={styles.terminalLabel}>{primaryTerminal}</Text>
            <Text style={styles.cardSubtitle}>Geofence match: Confident</Text>
          </View>
        );

      case 'uncertain':
        return (
          <View style={[styles.card, styles.cardOrange]}>
            <Text style={styles.cardHeader}>CURRENT ZONE (NEAR BOUNDARY)</Text>
            <Text style={styles.terminalLabel}>{primaryTerminal}</Text>
            <Text style={styles.cardSubtitle}>
              You are near the boundary of {primaryTerminal}.
            </Text>
          </View>
        );

      case 'ambiguous':
        return (
          <View style={[styles.card, styles.cardYellow]}>
            <Text style={styles.cardHeader}>AMBIGUOUS ZONE (OVERLAPPING)</Text>
            <Text style={styles.terminalLabel}>{primaryTerminal}</Text>
            <Text style={styles.cardSubtitle}>
              GPS accuracy (±{location.accuracy.toFixed(1)}m) creates boundary overlap.
            </Text>
            <View style={styles.ambiguityDetail}>
              <Text style={styles.ambiguityLabel}>Also near:</Text>
              <Text style={styles.ambiguityVal}>{overlappingTerminals.join(', ')}</Text>
              <Text style={styles.ambiguityResolution}>
                Resolution: Geometrically closest to {primaryTerminal} center.
              </Text>
            </View>
          </View>
        );

      case 'outside':
      default:
        return (
          <View style={[styles.card, styles.cardSlate]}>
            <Text style={styles.cardHeader}>CURRENT ZONE</Text>
            <Text style={styles.terminalLabel}>Airside / Non-Terminal Zone</Text>
            <Text style={styles.cardSubtitle}>
              Inside airport boundary, but outside all terminal buildings.
            </Text>
          </View>
        );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.ticketHeader}>
          <Text style={styles.cityText}>{city.toUpperCase()}</Text>
          <View style={styles.ticketRow}>
            <Text style={styles.iataText}>{iata}</Text>
            <Text style={styles.airplaneIcon}>✈️</Text>
            <Text style={styles.airportNameText}>{airportName}</Text>
          </View>
          {airportDetectionStatus === 'uncertain' && (
            <View style={styles.uncertainBanner}>
              <Text style={styles.uncertainBannerText}>⚠️ Boundary Proximity Caution</Text>
            </View>
          )}
        </View>

        {renderTerminalCard()}

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>DETAILED LOCATION SUMMARY</Text>

          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>AIRPORT</Text>
            <Text style={styles.summaryVal}>
              {airportName} ({iata})
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>TERMINAL</Text>
            <Text style={styles.summaryVal}>
              {terminalResult.primaryTerminal || 'Airside Area'}
              {terminalResult.status === 'ambiguous' && ' (Ambiguous)'}
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>TERMINALS IN DATASET</Text>
            <Text style={styles.summaryVal}>
              {terminals.length > 0
                ? terminals.map(t => t.name).join(', ')
                : 'None mapped in OSM for this airport'}
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>COORDINATES</Text>
            <Text style={styles.summaryValMono}>
              {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
            </Text>
          </View>
          <View style={[styles.summaryItem, { borderBottomWidth: 0 }]}>
            <Text style={styles.summaryLabel}>GPS ACCURACY</Text>
            <Text style={styles.summaryVal}>±{location.accuracy.toFixed(1)} meters</Text>
          </View>
        </View>

        <View style={styles.buttonContainer}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>⬅ Back to Airport Status</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.homeButton}
            onPress={() => navigation.popToTop()}
          >
            <Text style={styles.homeButtonText}>🏠 Back to Home Screen</Text>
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
  scrollContent: {
    padding: 20,
  },
  ticketHeader: {
    backgroundColor: '#1E293B',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
    borderBottomWidth: 0,
  },
  cityText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 12,
  },
  iataText: {
    color: '#6366F1',
    fontSize: 32,
    fontWeight: '900',
  },
  airplaneIcon: {
    fontSize: 20,
  },
  airportNameText: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  uncertainBanner: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 6,
    padding: 8,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  uncertainBannerText: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  card: {
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 24,
  },
  cardGreen: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderTopWidth: 2,
    borderTopColor: '#10B981',
  },
  cardOrange: {
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderTopWidth: 2,
    borderTopColor: '#F59E0B',
  },
  cardYellow: {
    backgroundColor: 'rgba(234, 179, 8, 0.08)',
    borderTopWidth: 2,
    borderTopColor: '#EAB308',
  },
  cardSlate: {
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
    borderTopWidth: 2,
    borderTopColor: '#94A3B8',
  },
  cardHeader: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  terminalLabel: {
    color: '#F8FAFC',
    fontSize: 28,
    fontWeight: 'bold',
    marginVertical: 10,
  },
  cardSubtitle: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '500',
  },
  ambiguityDetail: {
    backgroundColor: '#090D16',
    borderRadius: 8,
    padding: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  ambiguityLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  ambiguityVal: {
    color: '#F59E0B',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  ambiguityResolution: {
    color: '#EAB308',
    fontSize: 11,
    marginTop: 8,
    fontStyle: 'italic',
  },
  summaryCard: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 28,
  },
  summaryTitle: {
    color: '#6366F1',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 16,
  },
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  summaryLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  summaryVal: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
    marginLeft: 20,
  },
  summaryValMono: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace',
    textAlign: 'right',
  },
  buttonContainer: {
    gap: 12,
  },
  backButton: {
    backgroundColor: '#1E293B',
    borderRadius: 12,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  backButtonText: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: 'bold',
  },
  homeButton: {
    backgroundColor: 'transparent',
    borderRadius: 12,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  homeButtonText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default TerminalDetailScreen;
