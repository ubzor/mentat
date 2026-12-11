import { Redirect } from "expo-router";
import { useAuth } from "@/store/auth";

export default function Index() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return <Redirect href={user ? "/(tabs)" : "/(auth)/login"} />;
}
