"use client"

import Link from "next/link"
import { Facebook, Twitter, Linkedin, Instagram } from "lucide-react"
import { useLanguage } from "@/context/language-context"
import { useState } from "react"
import LoginModal from "./login-modal"

export default function Footer() {
  const { t } = useLanguage()
  const [isLoginOpen, setIsLoginOpen] = useState(false)

  return (
    <>
      <footer className="bg-primary text-primary-foreground">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-16">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
            <div>
              <h3 className="font-bold text-lg mb-4">Si Educational</h3>
              <p className="text-sm opacity-90">{t("empoweringLearners")}</p>
              <button
                onClick={() => setIsLoginOpen(true)}
                className="mt-4 px-3 py-1 text-xs font-semibold bg-primary-foreground/20 hover:bg-primary-foreground/30 rounded transition-colors"
              >
                {t("nav.admin")}
              </button>
            </div>
            <div>
              <h4 className="font-semibold mb-4">{t("explore")}</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link href="/courses" className="hover:opacity-80 transition-opacity">
                    {t("courses")}
                  </Link>
                </li>
                <li>
                  <Link href="/instructors" className="hover:opacity-80 transition-opacity">
                    {t("instructors")}
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:opacity-80 transition-opacity">
                    {t("pricing")}
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">{t("company")}</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link href="/about" className="hover:opacity-80 transition-opacity">
                    {t("aboutUs")}
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:opacity-80 transition-opacity">
                    {t("contact")}
                  </Link>
                </li>
                <li>
                  <Link href="/blog" className="hover:opacity-80 transition-opacity">
                    {t("blog")}
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">{t("followUs")}</h4>
              <div className="flex gap-4">
                <a href="#" aria-label="Facebook" className="hover:opacity-80 transition-opacity">
                  <Facebook className="w-5 h-5" />
                </a>
                <a href="#" aria-label="Twitter" className="hover:opacity-80 transition-opacity">
                  <Twitter className="w-5 h-5" />
                </a>
                <a href="#" aria-label="LinkedIn" className="hover:opacity-80 transition-opacity">
                  <Linkedin className="w-5 h-5" />
                </a>
                <a href="#" aria-label="Instagram" className="hover:opacity-80 transition-opacity">
                  <Instagram className="w-5 h-5" />
                </a>
              </div>
            </div>
          </div>

          <div className="border-t border-primary-foreground/20 pt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-sm">
            <p>&copy; 2025 Si Educational. {t("allRightsReserved")}</p>
            <div className="flex gap-6">
              <Link href="/privacy" className="hover:opacity-80 transition-opacity">
                {t("privacyPolicy")}
              </Link>
              <Link href="/terms" className="hover:opacity-80 transition-opacity">
                {t("termsOfService")}
              </Link>
            </div>
          </div>
        </div>
      </footer>
      <LoginModal isOpen={isLoginOpen} onClose={() => setIsLoginOpen(false)} />
    </>
  )
}
