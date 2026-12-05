import Link from "next/link";
import { motion } from "framer-motion";

const ContactSection = () => {
  return (
    <section
      id="contact"
      className="bg-blue-600 py-20 text-white dark:bg-blue-500"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        whileInView={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.8 }}
        className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8"
      >
        <h3 className="text-3xl font-bold">Connect to an Expert</h3>
        <p className="mt-4">
          Discuss your fitness goals and explore the coaching options that fit
          your circumstances.
        </p>

        <div className="mt-6 flex justify-center">
          <Link
            href="/expert-connect?source=homepage&back=%2F%23contact"
            className="rounded-lg bg-white px-8 py-3 font-bold text-blue-700 shadow transition hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-blue-600"
          >
            Connect to an Expert
          </Link>
        </div>
      </motion.div>
    </section>
  );
};

export default ContactSection;