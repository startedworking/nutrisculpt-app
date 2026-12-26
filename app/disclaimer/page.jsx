import Link from "next/link";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/disclaimer",
  "Health & Fitness Disclaimer",
  "Understand the limits of NutriSculpt’s fitness estimates, Snapshot and educational guidance, and when to seek professional advice.",
);

export default function Disclaimer() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 leading-relaxed [overflow-wrap:anywhere]">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-blue-700 underline underline-offset-2 dark:text-blue-300"
        >
          <span>&larr;</span> Back to Homepage
        </Link>
      </div>

      <h1 className="mb-6 text-3xl font-bold text-gray-900 dark:text-white">
        Health & Fitness Disclaimer
      </h1>

      <p className="mb-6 text-gray-600 dark:text-gray-400">
        Ankit Yadav provides fitness coaching and education through NutriSculpt.
        This guidance applies to the calculators, Fitness &amp; Health Snapshot and
        educational material on this site. No particular result is guaranteed.
      </p>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          1. Estimates and population references
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li>Calculators distinguish your recorded measurements from
            estimates and population references. Extra digits can clarify a
            screening boundary without improving predictive accuracy.</li>
          <li>They do not measure your individual physiology, body composition,
            metabolic rate, or actual maximum heart rate.</li>
          <li>They are not individualized prescriptions, targets, or medical
            diagnoses.</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          2. Not a substitute for professional advice
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li>This website does not provide medical advice, diagnosis, or
            treatment.</li>
          <li>It does not replace consultation with a qualified healthcare
            professional (doctor, physiotherapist, registered dietitian, etc.).</li>
          <li>Fitness coaching does not replace clinical rehabilitation or
            individual medical nutrition therapy.</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          3. Existing medical advice takes precedence
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          If you have a diagnosed medical condition, metabolic disorder, heart
          condition, kidney disease, diabetes, eating disorder history, are
          pregnant or postpartum, take medication (especially heart-rate-
          altering medications such as beta blockers), or have specific dietary
          or exercise restrictions from a healthcare provider, that guidance
          takes precedence over any estimate or general information on this
          website.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          4. Exercise and nutrition needs vary
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li>Individual responses to exercise and nutrition vary significantly.</li>
          <li>Population references such as the adult BMI interval of 18.5 to under 25
            and total water of 3.7 L/day for adult men describe groups. Personal needs vary.</li>
          <li>Follow the age, life-stage and health limits on each tool.
            Adult references should not guide a child’s diet or training.
            Where a result is unavailable, seek individual guidance instead of changing your answers.</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          5. Calculator-specific notes
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li><strong>BMI and reference weight</strong> provide screening context.
            They cannot distinguish muscle from fat or determine your ideal weight.</li>
          <li><strong>Energy and macros</strong> distinguish adult maintenance estimates,
            resting energy and example nutrient splits. Resting energy is not a daily intake
            minimum. The tools do not prescribe a calorie adjustment for weight loss or gain.</li>
          <li><strong>One-rep maximum.</strong> One repetition records the load you entered.
            Estimates from multiple repetitions depend on exercise, effort and technique.
            Neither establishes readiness for a maximal lift.</li>
          <li><strong>Daily hydration</strong> compares observed intake by body weight with
            separate population references. Both include food and beverages. Don’t add the figures
            together or use them as drinking targets. Follow prescribed fluid limits.</li>
          <li><strong>Heart-rate zones</strong> use a predicted or entered maximum.
            Actual maximum heart rate varies. Zone percentages cannot measure your
            thresholds or establish readiness for vigorous activity.</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          6. NutriSculpt enquiries do not replace emergency care
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          Submitting a &ldquo;Connect to an Expert&rdquo; enquiry is not a way to obtain
          urgent medical help. If you experience chest pain or pressure,
          fainting or severe dizziness, unusual severe breathlessness, or other
          concerning symptoms during or after exercise, stop immediately and
          contact emergency services.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          7. Use as a starting point
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          Exercise carries a risk of injury. Discuss suitability and any need for medical
          clearance with a qualified healthcare professional before starting or changing
          activity, especially if you have symptoms, an injury or a health condition.
          Use the estimates as a starting point for discussion and follow medical restrictions.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          8. Related pages
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li><Link href="/privacy-policy" className="text-blue-700 underline underline-offset-2 dark:text-blue-300">Privacy Notice</Link></li>
          <li><Link href="/terms" className="text-blue-700 underline underline-offset-2 dark:text-blue-300">Terms of Use</Link></li>
        </ul>
      </section>

      <p className="text-sm text-gray-600 dark:text-gray-300">
        Last updated <time dateTime="2026-12-25">25 December 2026</time>
      </p>
    </article>
  );
}
