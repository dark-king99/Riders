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
import * as customerService from '../services/customerService';
import type {NewDeliveryInput} from '../services/customerService';
import type {
  Delivery,
  DeliveryQuote,
  GeoPoint,
  LocationFix,
  NearbyRider,
  PaymentMethod,
} from '../types';

/**
 * Customer-side state: pricing quotes, nearby riders, the customer's
 * deliveries and live tracking (status + rider position) of one of them.
 */

interface CustomerState {
  quote: DeliveryQuote | null;
  quoting: boolean;
  nearbyRiders: NearbyRider[];
  loadingRiders: boolean;
  deliveries: Delivery[];
  loadingDeliveries: boolean;
  creating: boolean;
  /** Delivery currently opened in the tracking screen. */
  tracked: Delivery | null;
  riderFix: LocationFix | null;
  paying: boolean;
  cancelling: boolean;
  lastError: string | null;
}

type Action =
  | {type: 'QUOTING'; busy: boolean}
  | {type: 'QUOTE'; quote: DeliveryQuote | null}
  | {type: 'RIDERS_LOADING'; busy: boolean}
  | {type: 'RIDERS'; riders: NearbyRider[]}
  | {type: 'DELIVERIES_LOADING'; busy: boolean}
  | {type: 'DELIVERIES'; deliveries: Delivery[]}
  | {type: 'CREATING'; busy: boolean}
  | {type: 'TRACK'; delivery: Delivery | null}
  | {type: 'TRACKED_UPDATED'; delivery: Delivery}
  | {type: 'RIDER_FIX'; fix: LocationFix}
  | {type: 'PAYING'; busy: boolean}
  | {type: 'CANCELLING'; busy: boolean}
  | {type: 'ERROR'; error: string | null};

const initialState: CustomerState = {
  quote: null,
  quoting: false,
  nearbyRiders: [],
  loadingRiders: false,
  deliveries: [],
  loadingDeliveries: false,
  creating: false,
  tracked: null,
  riderFix: null,
  paying: false,
  cancelling: false,
  lastError: null,
};

function upsert(deliveries: Delivery[], delivery: Delivery): Delivery[] {
  const index = deliveries.findIndex(d => d.id === delivery.id);
  if (index === -1) {
    return [delivery, ...deliveries];
  }
  const next = deliveries.slice();
  next[index] = delivery;
  return next;
}

function reducer(state: CustomerState, action: Action): CustomerState {
  switch (action.type) {
    case 'QUOTING':
      return {...state, quoting: action.busy};
    case 'QUOTE':
      return {...state, quote: action.quote, quoting: false};
    case 'RIDERS_LOADING':
      return {...state, loadingRiders: action.busy};
    case 'RIDERS':
      return {...state, nearbyRiders: action.riders, loadingRiders: false};
    case 'DELIVERIES_LOADING':
      return {...state, loadingDeliveries: action.busy};
    case 'DELIVERIES':
      return {...state, deliveries: action.deliveries, loadingDeliveries: false};
    case 'CREATING':
      return {...state, creating: action.busy};
    case 'TRACK':
      return {
        ...state,
        tracked: action.delivery,
        riderFix: null,
        deliveries: action.delivery
          ? upsert(state.deliveries, action.delivery)
          : state.deliveries,
      };
    case 'TRACKED_UPDATED':
      return {
        ...state,
        tracked: state.tracked?.id === action.delivery.id ? action.delivery : state.tracked,
        deliveries: upsert(state.deliveries, action.delivery),
      };
    case 'RIDER_FIX':
      return {...state, riderFix: action.fix};
    case 'PAYING':
      return {...state, paying: action.busy};
    case 'CANCELLING':
      return {...state, cancelling: action.busy};
    case 'ERROR':
      return {
        ...state,
        lastError: action.error,
        quoting: false,
        loadingRiders: false,
        loadingDeliveries: false,
        creating: false,
        paying: false,
        cancelling: false,
      };
    default:
      return state;
  }
}

interface CustomerContextValue extends CustomerState {
  getQuote: (params: {
    pickup: customerService.NewDeliveryStopInput;
    dropoff: customerService.NewDeliveryStopInput;
  }) => Promise<void>;
  clearQuote: () => void;
  loadNearbyRiders: (around?: GeoPoint) => Promise<void>;
  loadDeliveries: () => Promise<void>;
  /** Create the request; resolves with the new delivery (already tracked). */
  submitRequest: (input: NewDeliveryInput) => Promise<Delivery | null>;
  /** Open live tracking for a delivery. */
  openTracking: (deliveryId: string) => Promise<void>;
  closeTracking: () => void;
  pay: (method: PaymentMethod) => Promise<boolean>;
  cancelTracked: () => Promise<void>;
  clearError: () => void;
}

const CustomerContext = createContext<CustomerContextValue | null>(null);

export function CustomerProvider({children}: {children: React.ReactNode}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const trackingUnsubscribe = useRef<(() => void) | null>(null);

  const fail = useCallback((e: unknown) => {
    dispatch({type: 'ERROR', error: errorMessage(e)});
  }, []);

  const stopRealtime = useCallback(() => {
    trackingUnsubscribe.current?.();
    trackingUnsubscribe.current = null;
  }, []);

  useEffect(() => stopRealtime, [stopRealtime]);

  const startRealtime = useCallback(
    (deliveryId: string) => {
      stopRealtime();
      trackingUnsubscribe.current = customerService.trackDelivery(deliveryId, {
        onStatus: async event => {
          if (event.delivery) {
            dispatch({type: 'TRACKED_UPDATED', delivery: event.delivery});
            return;
          }
          try {
            const fresh = await customerService.fetchDelivery(deliveryId);
            dispatch({type: 'TRACKED_UPDATED', delivery: fresh});
          } catch {
            // Keep last known state; next event will retry.
          }
        },
        onRiderLocation: fix => dispatch({type: 'RIDER_FIX', fix}),
      });
    },
    [stopRealtime],
  );

  const getQuote = useCallback(
    async (params: {
      pickup: customerService.NewDeliveryStopInput;
      dropoff: customerService.NewDeliveryStopInput;
    }) => {
      dispatch({type: 'QUOTING', busy: true});
      try {
        dispatch({type: 'QUOTE', quote: await customerService.fetchQuote(params)});
      } catch (e) {
        fail(e);
      }
    },
    [fail],
  );

  const loadNearbyRiders = useCallback(
    async (around?: GeoPoint) => {
      dispatch({type: 'RIDERS_LOADING', busy: true});
      try {
        dispatch({type: 'RIDERS', riders: await customerService.fetchNearbyRiders(around)});
      } catch (e) {
        fail(e);
      }
    },
    [fail],
  );

  const loadDeliveries = useCallback(async () => {
    dispatch({type: 'DELIVERIES_LOADING', busy: true});
    try {
      dispatch({type: 'DELIVERIES', deliveries: await customerService.fetchCustomerDeliveries()});
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  const submitRequest = useCallback(
    async (input: NewDeliveryInput): Promise<Delivery | null> => {
      dispatch({type: 'CREATING', busy: true});
      try {
        const delivery = await customerService.createDelivery(input);
        dispatch({type: 'TRACK', delivery});
        dispatch({type: 'QUOTE', quote: null});
        startRealtime(delivery.id);
        return delivery;
      } catch (e) {
        fail(e);
        return null;
      } finally {
        dispatch({type: 'CREATING', busy: false});
      }
    },
    [fail, startRealtime],
  );

  const openTracking = useCallback(
    async (deliveryId: string) => {
      const known = stateRef.current.deliveries.find(d => d.id === deliveryId) ?? null;
      dispatch({type: 'TRACK', delivery: known});
      startRealtime(deliveryId);
      try {
        dispatch({type: 'TRACKED_UPDATED', delivery: await customerService.fetchDelivery(deliveryId)});
      } catch (e) {
        if (!known) {
          fail(e);
        }
      }
    },
    [fail, startRealtime],
  );

  const closeTracking = useCallback(() => {
    stopRealtime();
    dispatch({type: 'TRACK', delivery: null});
  }, [stopRealtime]);

  const pay = useCallback(
    async (method: PaymentMethod): Promise<boolean> => {
      const tracked = stateRef.current.tracked;
      if (!tracked || stateRef.current.paying) {
        return false;
      }
      dispatch({type: 'PAYING', busy: true});
      try {
        const updated = await customerService.payForDelivery(tracked.id, method);
        dispatch({type: 'TRACKED_UPDATED', delivery: updated});
        return true;
      } catch (e) {
        fail(e);
        return false;
      } finally {
        dispatch({type: 'PAYING', busy: false});
      }
    },
    [fail],
  );

  const cancelTracked = useCallback(async () => {
    const tracked = stateRef.current.tracked;
    if (!tracked || stateRef.current.cancelling) {
      return;
    }
    dispatch({type: 'CANCELLING', busy: true});
    try {
      const updated = await customerService.cancelDelivery(tracked.id);
      dispatch({type: 'TRACKED_UPDATED', delivery: updated});
    } catch (e) {
      fail(e);
    } finally {
      dispatch({type: 'CANCELLING', busy: false});
    }
  }, [fail]);

  const value = useMemo<CustomerContextValue>(
    () => ({
      ...state,
      getQuote,
      clearQuote: () => dispatch({type: 'QUOTE', quote: null}),
      loadNearbyRiders,
      loadDeliveries,
      submitRequest,
      openTracking,
      closeTracking,
      pay,
      cancelTracked,
      clearError: () => dispatch({type: 'ERROR', error: null}),
    }),
    [
      state,
      getQuote,
      loadNearbyRiders,
      loadDeliveries,
      submitRequest,
      openTracking,
      closeTracking,
      pay,
      cancelTracked,
    ],
  );

  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>;
}

export function useCustomer(): CustomerContextValue {
  const ctx = useContext(CustomerContext);
  if (!ctx) {
    throw new Error('useCustomer must be used within a CustomerProvider');
  }
  return ctx;
}
