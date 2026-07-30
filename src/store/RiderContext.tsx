import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import {errorMessage} from '../api/client';
import {CONFIG} from '../config';
import {
  acceptOffer,
  completeDelivery as completeDeliveryApi,
  declineOffer,
  fetchActiveRiderDelivery,
  fetchRiderHistory,
  riderDispatch,
  updateDeliveryStatus,
} from '../services/deliveryService';
import {locationService} from '../services/locationService';
import {fetchRiderProfile, fetchWallet, updateRiderProfile} from '../services/profileService';
import type {RiderProfileUpdate} from '../services/profileService';
import type {
  ActiveDelivery,
  CompletedDelivery,
  DeliveryRequest,
  DeliveryStatus,
  EarningsSummary,
  GpsDeviceStatus,
  LocationFix,
  RiderAvailability,
  RiderProfile,
  Wallet,
} from '../types';

interface RiderState {
  availability: RiderAvailability;
  availabilityBusy: boolean;
  location: LocationFix | null;
  gpsDevice: GpsDeviceStatus;
  incomingRequest: DeliveryRequest | null;
  answeringRequest: boolean;
  activeDelivery: ActiveDelivery | null;
  updatingStatus: boolean;
  history: CompletedDelivery[];
  settlingPayment: boolean;
  profile: RiderProfile | null;
  wallet: Wallet | null;
  loadingProfile: boolean;
  lastError: string | null;
}

type Action =
  | {type: 'SET_AVAILABILITY'; availability: RiderAvailability}
  | {type: 'AVAILABILITY_BUSY'; busy: boolean}
  | {type: 'LOCATION_FIX'; fix: LocationFix}
  | {type: 'GPS_STATUS'; status: GpsDeviceStatus}
  | {type: 'REQUEST_RECEIVED'; request: DeliveryRequest}
  | {type: 'REQUEST_CLEARED'; deliveryId?: string}
  | {type: 'ANSWERING'; busy: boolean}
  | {type: 'DELIVERY_STARTED'; delivery: ActiveDelivery}
  | {type: 'UPDATING_STATUS'; busy: boolean}
  | {type: 'STATUS_UPDATED'; status: DeliveryStatus}
  | {type: 'PAYMENT_STARTED'}
  | {type: 'DELIVERY_COMPLETED'; completed: CompletedDelivery}
  | {type: 'HISTORY_LOADED'; history: CompletedDelivery[]}
  | {type: 'PROFILE_LOADING'; loading: boolean}
  | {type: 'PROFILE_LOADED'; profile: RiderProfile}
  | {type: 'WALLET_LOADED'; wallet: Wallet}
  | {type: 'ERROR'; error: string | null};

const initialState: RiderState = {
  availability: 'offline',
  availabilityBusy: false,
  location: locationService.lastFix,
  gpsDevice: locationService.deviceStatus,
  incomingRequest: null,
  answeringRequest: false,
  activeDelivery: null,
  updatingStatus: false,
  history: [],
  settlingPayment: false,
  profile: null,
  wallet: null,
  loadingProfile: false,
  lastError: null,
};

function reducer(state: RiderState, action: Action): RiderState {
  switch (action.type) {
    case 'SET_AVAILABILITY':
      return {
        ...state,
        availability: action.availability,
        // Going offline withdraws any request still waiting for an answer.
        incomingRequest:
          action.availability === 'offline' ? null : state.incomingRequest,
      };
    case 'AVAILABILITY_BUSY':
      return {...state, availabilityBusy: action.busy};
    case 'LOCATION_FIX':
      return {...state, location: action.fix};
    case 'GPS_STATUS':
      return {...state, gpsDevice: action.status};
    case 'REQUEST_RECEIVED':
      // Never interrupt an active delivery or an open request.
      if (state.activeDelivery || state.incomingRequest) {
        return state;
      }
      return {...state, incomingRequest: action.request};
    case 'REQUEST_CLEARED':
      if (action.deliveryId && state.incomingRequest?.id !== action.deliveryId) {
        return state;
      }
      return {...state, incomingRequest: null};
    case 'ANSWERING':
      return {...state, answeringRequest: action.busy};
    case 'DELIVERY_STARTED':
      return {...state, incomingRequest: null, activeDelivery: action.delivery};
    case 'UPDATING_STATUS':
      return {...state, updatingStatus: action.busy};
    case 'STATUS_UPDATED':
      if (!state.activeDelivery) {
        return state;
      }
      return {
        ...state,
        activeDelivery: {...state.activeDelivery, status: action.status},
      };
    case 'PAYMENT_STARTED':
      return {...state, settlingPayment: true, lastError: null};
    case 'DELIVERY_COMPLETED':
      return {
        ...state,
        settlingPayment: false,
        activeDelivery: null,
        history: [action.completed, ...state.history],
      };
    case 'HISTORY_LOADED':
      return {...state, history: action.history};
    case 'PROFILE_LOADING':
      return {...state, loadingProfile: action.loading};
    case 'PROFILE_LOADED':
      return {...state, profile: action.profile, loadingProfile: false};
    case 'WALLET_LOADED':
      return {...state, wallet: action.wallet};
    case 'ERROR':
      return {
        ...state,
        lastError: action.error,
        settlingPayment: false,
        answeringRequest: false,
        updatingStatus: false,
        availabilityBusy: false,
        loadingProfile: false,
      };
    default:
      return state;
  }
}

interface RiderContextValue extends RiderState {
  earnings: EarningsSummary;
  goOnline: () => Promise<void>;
  goOffline: () => Promise<void>;
  /** (Re)start the GPS stream without changing availability. */
  connectGps: () => void;
  acceptRequest: () => Promise<boolean>;
  declineRequest: () => Promise<void>;
  /** Advance the active delivery to the next status (server-confirmed). */
  updateStatus: (status: DeliveryStatus) => Promise<void>;
  /** Mark delivered; backend settles the commission via LibPay. */
  completeDelivery: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshHistory: () => Promise<void>;
  saveProfile: (update: RiderProfileUpdate) => Promise<boolean>;
  clearError: () => void;
}

const RiderContext = createContext<RiderContextValue | null>(null);

export function RiderProvider({children}: {children: React.ReactNode}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const fail = useCallback((e: unknown) => {
    dispatch({type: 'ERROR', error: errorMessage(e)});
  }, []);

  // GPS streams → state; forward fixes to dispatch while on duty.
  useEffect(
    () =>
      locationService.subscribe(fix => {
        dispatch({type: 'LOCATION_FIX', fix});
        const current = stateRef.current;
        if (current.availability === 'online' || current.activeDelivery) {
          riderDispatch.reportLocation(fix);
        }
      }),
    [],
  );
  useEffect(
    () =>
      locationService.subscribeDeviceStatus(status => dispatch({type: 'GPS_STATUS', status})),
    [],
  );

  // Initial load: profile, wallet, history and any in-flight delivery.
  useEffect(() => {
    let cancelled = false;
    dispatch({type: 'PROFILE_LOADING', loading: true});
    (async () => {
      const results = await Promise.allSettled([
        fetchRiderProfile(),
        fetchWallet(),
        fetchRiderHistory(),
        fetchActiveRiderDelivery(),
      ]);
      if (cancelled) {
        return;
      }
      const [profile, wallet, history, active] = results;
      if (profile.status === 'fulfilled') {
        dispatch({type: 'PROFILE_LOADED', profile: profile.value});
      } else {
        dispatch({type: 'ERROR', error: errorMessage(profile.reason, 'Could not load profile')});
      }
      if (wallet.status === 'fulfilled') {
        dispatch({type: 'WALLET_LOADED', wallet: wallet.value});
      }
      if (history.status === 'fulfilled') {
        dispatch({type: 'HISTORY_LOADED', history: history.value});
      }
      if (active.status === 'fulfilled' && active.value) {
        const d = active.value;
        dispatch({
          type: 'DELIVERY_STARTED',
          delivery: {
            id: d.id,
            createdAt: d.createdAt,
            pickup: d.pickup,
            dropoff: d.dropoff,
            distanceKm: d.distanceKm,
            fee: d.fee,
            riderCommission: d.riderCommission,
            packageNote: d.packageNote,
            expiresInSeconds: 0,
            status: d.status,
            acceptedAt: d.createdAt,
            paymentMethod: d.paymentMethod,
          },
        });
        void locationService.start();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Leaving rider mode (unmount) turns the duty channel off.
  useEffect(
    () => () => {
      if (stateRef.current.availability === 'online') {
        void riderDispatch.disconnect();
      }
      void locationService.stop();
    },
    [],
  );

  const connectGps = useCallback(() => {
    void locationService.start();
  }, []);

  const goOnline = useCallback(async () => {
    dispatch({type: 'AVAILABILITY_BUSY', busy: true});
    try {
      await locationService.start();
      await riderDispatch.connect({
        onOffer: request => dispatch({type: 'REQUEST_RECEIVED', request}),
        onOfferWithdrawn: deliveryId => dispatch({type: 'REQUEST_CLEARED', deliveryId}),
      });
      dispatch({type: 'SET_AVAILABILITY', availability: 'online'});
    } catch (e) {
      fail(e);
    } finally {
      dispatch({type: 'AVAILABILITY_BUSY', busy: false});
    }
  }, [fail]);

  const goOffline = useCallback(async () => {
    dispatch({type: 'AVAILABILITY_BUSY', busy: true});
    try {
      await riderDispatch.disconnect();
    } catch (e) {
      fail(e);
    } finally {
      // Keep the GPS stream up while a delivery is still in progress.
      if (!stateRef.current.activeDelivery) {
        void locationService.stop();
      }
      dispatch({type: 'SET_AVAILABILITY', availability: 'offline'});
      dispatch({type: 'AVAILABILITY_BUSY', busy: false});
    }
  }, [fail]);

  const acceptRequest = useCallback(async (): Promise<boolean> => {
    const request = stateRef.current.incomingRequest;
    if (!request || stateRef.current.answeringRequest) {
      return false;
    }
    dispatch({type: 'ANSWERING', busy: true});
    try {
      const delivery = await acceptOffer(request);
      dispatch({type: 'DELIVERY_STARTED', delivery});
      return true;
    } catch (e) {
      // Offer may have expired or gone to another rider.
      dispatch({type: 'REQUEST_CLEARED', deliveryId: request.id});
      fail(e);
      return false;
    } finally {
      dispatch({type: 'ANSWERING', busy: false});
    }
  }, [fail]);

  const declineRequest = useCallback(async () => {
    const request = stateRef.current.incomingRequest;
    if (!request) {
      return;
    }
    dispatch({type: 'REQUEST_CLEARED', deliveryId: request.id});
    try {
      await declineOffer(request.id);
    } catch {
      // Dispatcher treats silence as a decline; nothing to recover.
    }
  }, []);

  const updateStatus = useCallback(
    async (status: DeliveryStatus) => {
      const delivery = stateRef.current.activeDelivery;
      if (!delivery || stateRef.current.updatingStatus) {
        return;
      }
      dispatch({type: 'UPDATING_STATUS', busy: true});
      try {
        const updated = await updateDeliveryStatus(delivery.id, status);
        dispatch({type: 'STATUS_UPDATED', status: updated.status});
      } catch (e) {
        fail(e);
      } finally {
        dispatch({type: 'UPDATING_STATUS', busy: false});
      }
    },
    [fail],
  );

  const completeDelivery = useCallback(async () => {
    const delivery = stateRef.current.activeDelivery;
    if (!delivery || stateRef.current.settlingPayment) {
      return;
    }
    dispatch({type: 'PAYMENT_STARTED'});
    try {
      const settled = await completeDeliveryApi(delivery.id);
      dispatch({
        type: 'DELIVERY_COMPLETED',
        completed: {
          id: settled.id,
          completedAt: settled.completedAt ?? Date.now(),
          fee: settled.fee,
          commissionEarned: settled.riderCommission,
          distanceKm: settled.distanceKm,
          dropoffAddress: settled.dropoff.address,
          paymentTransactionId: settled.paymentTransactionId,
        },
      });
      fetchWallet()
        .then(wallet => dispatch({type: 'WALLET_LOADED', wallet}))
        .catch(() => {});
      if (stateRef.current.availability === 'offline') {
        void locationService.stop();
      }
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  const refreshProfile = useCallback(async () => {
    dispatch({type: 'PROFILE_LOADING', loading: true});
    try {
      const [profile, wallet] = await Promise.all([fetchRiderProfile(), fetchWallet()]);
      dispatch({type: 'PROFILE_LOADED', profile});
      dispatch({type: 'WALLET_LOADED', wallet});
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  const refreshHistory = useCallback(async () => {
    try {
      dispatch({type: 'HISTORY_LOADED', history: await fetchRiderHistory()});
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  const saveProfile = useCallback(
    async (update: RiderProfileUpdate): Promise<boolean> => {
      dispatch({type: 'PROFILE_LOADING', loading: true});
      try {
        const profile = await updateRiderProfile(update);
        dispatch({type: 'PROFILE_LOADED', profile});
        return true;
      } catch (e) {
        fail(e);
        return false;
      }
    },
    [fail],
  );

  const earnings = useMemo<EarningsSummary>(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const today = state.history.filter(d => d.completedAt >= startOfDay.getTime());
    const week = state.history.filter(d => d.completedAt >= weekAgo);
    return {
      todayTotal: today.reduce((sum, d) => sum + d.commissionEarned, 0),
      deliveriesToday: today.length,
      weekTotal: week.reduce((sum, d) => sum + d.commissionEarned, 0),
      commissionRate: state.profile?.commissionRate ?? CONFIG.COMMISSION_RATE,
    };
  }, [state.history, state.profile?.commissionRate]);

  const value = useMemo<RiderContextValue>(
    () => ({
      ...state,
      earnings,
      goOnline,
      goOffline,
      connectGps,
      acceptRequest,
      declineRequest,
      updateStatus,
      completeDelivery,
      refreshProfile,
      refreshHistory,
      saveProfile,
      clearError: () => dispatch({type: 'ERROR', error: null}),
    }),
    [
      state,
      earnings,
      goOnline,
      goOffline,
      connectGps,
      acceptRequest,
      declineRequest,
      updateStatus,
      completeDelivery,
      refreshProfile,
      refreshHistory,
      saveProfile,
    ],
  );

  return <RiderContext.Provider value={value}>{children}</RiderContext.Provider>;
}

export function useRider(): RiderContextValue {
  const ctx = useContext(RiderContext);
  if (!ctx) {
    throw new Error('useRider must be used within a RiderProvider');
  }
  return ctx;
}
