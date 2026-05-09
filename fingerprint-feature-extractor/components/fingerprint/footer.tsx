import { Fingerprint, Github, Mail, Shield, Lock } from "lucide-react";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-border/60 bg-card mt-20">
      <div className="mx-auto max-w-6xl w-full px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-10">
          {/* Brand */}
          <div className="flex flex-col gap-4 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-primary/15 p-2 ring-1 ring-primary/20">
                <Fingerprint className="h-5 w-5 text-primary" />
              </div>
              <span className="font-bold text-lg text-foreground">
                Bio<span className="text-primary">Health</span>
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Enterprise fingerprint biometrics — secure, fast, and accurate
              verification and identification.
            </p>
          </div>

          {/* Features */}
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
              Features
            </h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {[
                { href: "/verify", label: "1:1 Verification" },
                { href: "/identify", label: "1:N Identification" },
                { href: "/enroll", label: "Subject Enrollment" },
              ].map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="hover:text-primary transition-colors duration-150"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Security */}
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider flex items-center gap-2">
              <Shield className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Security
            </h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {[
                { icon: Lock, label: "AES-256 Encrypted Templates" },
                { icon: Shield, label: "WCAG 2.1 AA Compliant" },
                { icon: Shield, label: "SSL/TLS Protected" },
              ].map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5 text-primary/70 shrink-0" aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
              Support
            </h3>
            <div className="space-y-2.5 text-sm text-muted-foreground">
              <a
                href="mailto:support@biohealth.io"
                className="flex items-center gap-2 hover:text-primary transition-colors duration-150"
              >
                <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                support@biohealth.io
              </a>
              <a
                href="https://github.com"
                className="flex items-center gap-2 hover:text-primary transition-colors duration-150"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Github className="h-4 w-4 shrink-0" aria-hidden="true" />
                GitHub Repository
              </a>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-border/60 pt-6 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-muted-foreground">
          <p>© {currentYear} BioHealth. All rights reserved.</p>
          <div className="flex gap-6">
            {["Privacy Policy", "Terms of Service", "Security"].map((label) => (
              <a
                key={label}
                href="#"
                className="hover:text-primary transition-colors duration-150"
              >
                {label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
