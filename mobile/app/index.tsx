import { Redirect } from 'expo-router';
import { homeFor, useAuth } from '../src/auth';

export default function Gate() {
  const { user, ready, emailSkipped } = useAuth();
  if (!ready) return null;
  return <Redirect href={user ? homeFor(user, emailSkipped) : '/welcome'} />;
}
