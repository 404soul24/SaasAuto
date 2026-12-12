import HomePage from './home';

// StoreProvider renders a skeleton until localStorage loads client-side, so
// this client segment can't be instant-validated during prerender.
export const instant = false;

export default function Page() {
  return <HomePage />;
}
