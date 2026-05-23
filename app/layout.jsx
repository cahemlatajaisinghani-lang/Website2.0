import './globals.css';

export const metadata = {
  title: 'Local Group Links Directory',
  description: 'Find and submit WhatsApp and Telegram groups by country, city, residential area, office area, society and building.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
