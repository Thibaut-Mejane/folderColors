import { useCallback, useEffect, useState } from 'react';

export interface OrderSummary {
  id: string;
  number: number;
  status: 'pending' | 'shipped' | 'delivered';
}

export function useOrders() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const res = await fetch('https://api.acme.dev/orders/me');
    setOrders(await res.json());
    setRefreshing(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { orders, refreshing, refresh };
}
