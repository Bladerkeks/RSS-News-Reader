import * as Network from 'expo-network';
import type { Network as NetworkKind } from '../domain/types.ts';

export async function currentNetwork(): Promise<NetworkKind> {
  try {
    const state = await Network.getNetworkStateAsync();
    if (!state.isConnected) return 'none';
    return state.type === Network.NetworkStateType.WIFI ||
      state.type === Network.NetworkStateType.ETHERNET
      ? 'wifi'
      : 'mobile';
  } catch {
    return 'none';
  }
}
