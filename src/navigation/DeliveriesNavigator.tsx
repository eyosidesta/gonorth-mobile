import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import DeliveryListScreen from '../screens/deliveries/DeliveryListScreen';
import DeliveryDetailScreen from '../screens/deliveries/DeliveryDetailScreen';
import CreateDeliveryScreen from '../screens/deliveries/CreateDeliveryScreen';

const Stack = createNativeStackNavigator();

export default function DeliveriesNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="DeliveryList" component={DeliveryListScreen} options={{ headerShown: false }} />
      <Stack.Screen name="DeliveryDetail" component={DeliveryDetailScreen as any} options={{ headerShown: false }} />
      <Stack.Screen name="CreateDelivery" component={CreateDeliveryScreen as any} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}
