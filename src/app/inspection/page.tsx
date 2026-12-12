import InspectionPage from './inspection-client';

// Same localStorage-gated StoreProvider as `/` — see src/app/page.tsx.
export const instant = false;

export default function Page() {
  return <InspectionPage />;
}
