import { Navbar } from "@/components/shared/Navbar";
import { Footer } from "@/components/shared/Footer";
import { HeroSection } from "@/components/landing/HeroSection";
import { PlatformHighlights } from "@/components/landing/PlatformHighlights";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { FeaturedJobs } from "@/components/landing/FeaturedJobs";
import { EmployersSection, ApplicantsSection } from "@/components/landing/AudienceSections";
import { ResponsibleAI } from "@/components/landing/ResponsibleAI";
import { FAQSection } from "@/components/landing/FAQSection";
import { CTASection } from "@/components/landing/CTASection";

export default function Home() {
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <Navbar />
    <main id="main">
      <HeroSection />
      <FeaturesSection />
      <PlatformHighlights />
      <HowItWorks />
      <FeaturedJobs />
      <EmployersSection />
      <ApplicantsSection />
      <ResponsibleAI />
      <FAQSection />
      <CTASection />
    </main>
    <Footer />
  </>;
}