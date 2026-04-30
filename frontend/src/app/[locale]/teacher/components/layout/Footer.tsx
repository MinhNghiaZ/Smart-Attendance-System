export default function Footer() {
  return (
    <div className="flex w-full flex-col items-center justify-between px-1 pb-8 pt-3 lg:flex-row xl:px-0">
      <p className="mb-4 text-center text-sm font-medium text-gray-600 dark:text-gray-400 sm:!mb-0 md:text-lg">
        <span className="mb-4 text-center text-sm text-gray-600 dark:text-gray-400 sm:!mb-0 md:text-base">
          ©{new Date().getFullYear()} Smart Attendance System — EIU University
        </span>
      </p>
      <div>
        <ul className="flex flex-wrap items-center gap-3 sm:flex-nowrap md:gap-10">
          <li>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="#"
              className="text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white md:text-base"
            >
              Support
            </a>
          </li>
          <li>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="#"
              className="text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white md:text-base"
            >
              Privacy
            </a>
          </li>
          <li>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="#"
              className="text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white md:text-base"
            >
              Terms
            </a>
          </li>
        </ul>
      </div>
    </div>
  );
}
