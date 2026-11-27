import Image from "next/image";

export function HeroSection() {
  return (
    <section className="hero" id="home" aria-labelledby="hero-title">
      <Image className="hero-image" src="/images/landing/hero.webp" alt="" fill priority sizes="100vw" />
      <div className="wrap hero-content">
        <div className="hero-copy">
          <p className="hero-label">Recruitment in the Philippines</p>
          <h1 id="hero-title">Find your next <span>opportunity.</span></h1>
          <p className="hero-description">Explore jobs across the Philippines. Hiring teams can see how SmartHire helps them review applications and compare qualifications for a role.</p>
          <div className="actions">
            <a className="button inverse" href="#jobs">Explore Jobs</a>
            <a className="button on-dark" href="#employers">For Employers</a>
          </div>
        </div>
      </div>
    </section>
  );
}