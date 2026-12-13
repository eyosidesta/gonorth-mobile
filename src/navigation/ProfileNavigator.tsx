import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ProfileScreen from '../screens/profile/ProfileScreen';
import EditProfileScreen from '../screens/profile/EditProfileScreen';
import DriverOnboardingScreen from '../screens/profile/DriverOnboardingScreen';
import VehiclesScreen from '../screens/profile/VehiclesScreen';
import VehicleFormScreen from '../screens/profile/VehicleFormScreen';

const Stack = createNativeStackNavigator();

export default function ProfileNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="ProfileHome" component={ProfileScreen} options={{ title: 'Profile' }} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: 'Edit Profile' }} />
      <Stack.Screen name="DriverOnboarding" component={DriverOnboardingScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Vehicles" component={VehiclesScreen} options={{ headerShown: false }} />
      <Stack.Screen name="VehicleForm" component={VehicleFormScreen as any} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}
