// components/HowToSchema.tsx
//
// Homepage HowTo structured data for the 5-step rental process.
// Renders a JSON-LD <script> tag. Import and drop this into app/page.tsx
// so AI answer engines and Google can read the booking process as steps.

export default function HowToSchema() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: "How to rent a cedar hot tub from Cedar Soak Co. in Dayton, Ohio",
    description:
      "Reserve your dates, we deliver and set up the cedar hot tub, walk you through it, you relax, and we return for pickup.",
    totalTime: "P3D",
    step: [
      {
        "@type": "HowToStep",
        name: "Reserve your dates",
        text: "Choose your preferred dates and tell us a bit about your location so we can plan delivery. A $249 deposit locks in your dates.",
      },
      {
        "@type": "HowToStep",
        name: "We deliver and set up",
        text: "We deliver, position, and level the Cedar Soak. You fill the tub from your outdoor spigot (about 2 hours) and start the fire when you're ready.",
      },
      {
        "@type": "HowToStep",
        name: "Personal walkthrough",
        text: "Before we leave, we show you exactly how to operate and maintain the temperature.",
      },
      {
        "@type": "HowToStep",
        name: "Relax",
        text: "Enjoy your private cedar retreat — two nights with the Winter Weekday Special or three with the Cedar Soak.",
      },
      {
        "@type": "HowToStep",
        name: "We return",
        text: "We drain the tub in an approved area and haul away the entire setup. No cleanup, no hassle.",
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
