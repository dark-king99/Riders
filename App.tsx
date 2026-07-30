import React, {useState} from 'react';
import {SafeAreaView, StatusBar, StyleSheet} from 'react-native';
import {CONFIG} from './src/config';
import {installPreviewBackend} from './src/preview';
import {DeliveryRequestModal} from './src/components/DeliveryRequestModal';
import {ScreenTransition} from './src/components/motion';
import {ActiveDeliveryScreen} from './src/screens/ActiveDeliveryScreen';
import {CustomerDeliveriesScreen} from './src/screens/customer/CustomerDeliveriesScreen';
import {CustomerHomeScreen} from './src/screens/customer/CustomerHomeScreen';
import {CustomerTrackingScreen} from './src/screens/customer/CustomerTrackingScreen';
import {DashboardScreen} from './src/screens/DashboardScreen';
import {EarningsScreen} from './src/screens/EarningsScreen';
import {LoginScreen} from './src/screens/LoginScreen';
import {ProfileScreen} from './src/screens/ProfileScreen';
import {TrackingScreen} from './src/screens/TrackingScreen';
import {CustomerProvider, useCustomer} from './src/store/CustomerContext';
import {RiderProvider, useRider} from './src/store/RiderContext';
import {SessionProvider, useSession} from './src/store/SessionContext';
import {colors} from './src/theme';

if (CONFIG.PREVIEW_MODE) {
  installPreviewBackend();
}

type RiderScreen = 'dashboard' | 'delivery' | 'earnings' | 'tracking' | 'profile';
type CustomerScreen = 'home' | 'deliveries' | 'tracking';

/**
 * Lightweight in-module navigation (no external navigator) so the
 * module stays dependency-light and easy to embed in the Flutter
 * super app's RN host.
 */
function RiderShell() {
  const [screen, setScreen] = useState<RiderScreen>('dashboard');
  const {incomingRequest, answeringRequest, acceptRequest, declineRequest} = useRider();

  const handleAccept = async () => {
    if (await acceptRequest()) {
      setScreen('delivery');
    }
  };

  return (
    <>
      <ScreenTransition screenKey={screen}>
        {screen === 'dashboard' && (
          <DashboardScreen
            onOpenActiveDelivery={() => setScreen('delivery')}
            onOpenEarnings={() => setScreen('earnings')}
            onOpenTracking={() => setScreen('tracking')}
            onOpenProfile={() => setScreen('profile')}
          />
        )}
        {screen === 'delivery' && (
          <ActiveDeliveryScreen onBack={() => setScreen('dashboard')} />
        )}
        {screen === 'earnings' && <EarningsScreen onBack={() => setScreen('dashboard')} />}
        {screen === 'tracking' && <TrackingScreen onBack={() => setScreen('dashboard')} />}
        {screen === 'profile' && <ProfileScreen onBack={() => setScreen('dashboard')} />}
      </ScreenTransition>

      <DeliveryRequestModal
        request={incomingRequest}
        busy={answeringRequest}
        onAccept={() => void handleAccept()}
        onDecline={() => void declineRequest()}
      />
    </>
  );
}

function CustomerShell() {
  const [screen, setScreen] = useState<CustomerScreen>('home');
  const {openTracking, closeTracking} = useCustomer();

  const showTracking = (deliveryId: string) => {
    void openTracking(deliveryId);
    setScreen('tracking');
  };

  const leaveTracking = (target: CustomerScreen) => {
    closeTracking();
    setScreen(target);
  };

  return (
    <ScreenTransition screenKey={screen}>
      {screen === 'home' && (
        <CustomerHomeScreen
          onOpenDeliveries={() => setScreen('deliveries')}
          onRequestCreated={() => setScreen('tracking')}
        />
      )}
      {screen === 'deliveries' && (
        <CustomerDeliveriesScreen
          onBack={() => setScreen('home')}
          onOpenDelivery={showTracking}
        />
      )}
      {screen === 'tracking' && (
        <CustomerTrackingScreen onBack={() => leaveTracking('deliveries')} />
      )}
    </ScreenTransition>
  );
}

function AppShell() {
  const {signedIn, mode} = useSession();

  if (!signedIn) {
    return <LoginScreen />;
  }
  if (mode === 'customer') {
    return (
      <CustomerProvider>
        <CustomerShell />
      </CustomerProvider>
    );
  }
  return (
    <RiderProvider>
      <RiderShell />
    </RiderProvider>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <AppShell />
      </SafeAreaView>
    </SessionProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
