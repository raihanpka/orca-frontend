export function JsonLd() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://useorca.vercel.app";

  const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "ORCA Logistics Intelligence",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "Web",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD"
    },
    "description": "AI-Powered Carbon-Aware Logistics Intelligence for Resilient & Sustainable Delivery Networks.",
    "url": baseUrl,
    "image": `${baseUrl}/orca-design.jpg`,
    "author": {
      "@type": "Organization",
      "name": "Tim Manusia yang tak pakai AI akan kalah",
      "url": baseUrl
    },
    "publisher": {
      "@type": "Organization",
      "name": "AI Open Innovation Challenge"
    },
    "featureList": [
      "AI Route Optimization",
      "Real-time Carbon Telemetry & Emissions Analytics",
      "Fleet & Waybill Control Tower",
      "Multi-modal Resilience Monitoring",
      "Scope 3 Reduction Insights"
    ]
  };

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Tim Manusia yang tak pakai AI akan kalah",
    "url": baseUrl,
    "logo": `${baseUrl}/icon.svg`,
    "sameAs": [
      "https://useorca.vercel.app"
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
    </>
  );
}
