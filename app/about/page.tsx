"use client"
import Link from "next/link"
import { ChevronLeft, Users, BookOpen, Award, Zap } from "lucide-react"
import Footer from "@/components/footer"
import { useLanguage } from "@/context/language-context"

export default function AboutPage() {
  const { t } = useLanguage()
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary/10 to-accent/10 py-12 px-4 md:px-8 border-b border-border">
        <div className="max-w-4xl mx-auto">
          <Link
            href="/"
            className="inline-flex items-center gap-1 mb-4 text-primary hover:text-primary/80 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> {t("about.back")}
          </Link>
          <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-4">{t("about.title")}</h1>
          <p className="text-lg text-muted-foreground max-w-2xl">{t("about.subtitle")}</p>
        </div>
      </section>

      <div className="flex-1 px-4 md:px-8 py-16">
        <div className="max-w-4xl mx-auto space-y-16">
          {/* Mission Section */}
          <section>
            <h2 className="text-3xl font-bold text-foreground mb-6">{t("about.mission")}</h2>
            <p className="text-lg text-muted-foreground leading-relaxed mb-4">{t("about.mission_full")}</p>
            <p className="text-lg text-muted-foreground leading-relaxed">{t("about.mission_full2")}</p>
          </section>

          {/* Core Values */}
          <section>
            <h2 className="text-3xl font-bold text-foreground mb-8">{t("about.values")}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-card rounded-lg border border-border p-6">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-10 w-10 rounded-lg bg-primary/10">
                      <BookOpen className="h-6 w-6 text-primary" />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground mb-2">{t("about.quality")}</h3>
                    <p className="text-muted-foreground">{t("about.quality_desc")}</p>
                  </div>
                </div>
              </div>

              <div className="bg-card rounded-lg border border-border p-6">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-10 w-10 rounded-lg bg-accent/10">
                      <Users className="h-6 w-6 text-accent" />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground mb-2">{t("about.community")}</h3>
                    <p className="text-muted-foreground">{t("about.community_desc")}</p>
                  </div>
                </div>
              </div>

              <div className="bg-card rounded-lg border border-border p-6">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-10 w-10 rounded-lg bg-secondary/10">
                      <Award className="h-6 w-6 text-secondary" />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground mb-2">{t("about.excellence")}</h3>
                    <p className="text-muted-foreground">{t("about.excellence_desc")}</p>
                  </div>
                </div>
              </div>

              <div className="bg-card rounded-lg border border-border p-6">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-10 w-10 rounded-lg bg-accent/10">
                      <Zap className="h-6 w-6 text-accent" />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground mb-2">{t("about.innovation")}</h3>
                    <p className="text-muted-foreground">{t("about.innovation_desc")}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Stats Section */}
          <section className="bg-card rounded-lg border border-border p-8">
            <h2 className="text-3xl font-bold text-foreground mb-8 text-center">{t("about.numbers_title")}</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
              <div>
                <p className="text-4xl font-bold text-primary mb-2">160+</p>
                <p className="text-muted-foreground">{t("about.courses")}</p>
              </div>
              <div>
                <p className="text-4xl font-bold text-accent mb-2">50K+</p>
                <p className="text-muted-foreground">{t("about.learners")}</p>
              </div>
              <div>
                <p className="text-4xl font-bold text-secondary mb-2">200+</p>
                <p className="text-muted-foreground">{t("about.experts")}</p>
              </div>
              <div>
                <p className="text-4xl font-bold text-primary mb-2">4.8★</p>
                <p className="text-muted-foreground">{t("about.rating")}</p>
              </div>
            </div>
          </section>

          {/* Call to Action */}
          <section className="text-center py-8">
            <h2 className="text-3xl font-bold text-foreground mb-4">{t("about.cta_title")}</h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">{t("about.cta_text")}</p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/courses"
                className="inline-flex items-center justify-center px-6 py-3 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-colors"
              >
                {t("about.explore")}
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center px-6 py-3 border-2 border-primary text-primary rounded-lg font-semibold hover:bg-primary/5 transition-colors"
              >
                {t("about.return")}
              </Link>
            </div>
          </section>
        </div>
      </div>

      <Footer />
    </div>
  )
}
