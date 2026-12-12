import { useCallback, useEffect, useState } from "react";
import API from "../services/api";
import { motion } from "framer-motion";
import {
  Building2,
  Users,
  PlusCircle,
  CheckCircle,
  Loader2,
} from "lucide-react";

function Departments() {
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({
    department_name: "",
    description: "",
  });

  const [employees, setEmployees] = useState([]);
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [creatingDepartment, setCreatingDepartment] = useState(false);
  const [assigningEmployees, setAssigningEmployees] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [departmentsRes, employeesRes] = await Promise.all([
        API.get("/departments"),
        API.get("/admin/employees"),
      ]);
      setDepartments(departmentsRes.data || []);
      setEmployees(employeesRes.data || []);
    } catch (error) {
      console.error(error);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setSelectedEmployeeIds(
      selectedDeptId
        ? employees
          .filter((employee) => String(employee.department_id) === String(selectedDeptId))
          .map((employee) => employee.id)
        : []
    );
  }, [employees, selectedDeptId]);

  const createDepartment = async (e) => {
    e.preventDefault();

    if (creatingDepartment) return;

    setCreatingDepartment(true);

    try {
      await API.post("/departments", form);

      setForm({
        department_name: "",
        description: "",
      });

      loadData();
    } catch (error) {
      alert(
        error.response?.data?.message ||
          "Failed to create department"
      );
    } finally {
      setCreatingDepartment(false);
    }
  };

  const assignEmployees = async (e) => {
    e.preventDefault();

    if (assigningEmployees || !selectedDeptId) return;

    setAssigningEmployees(true);

    try {
      await API.post(
        `/departments/${selectedDeptId}/assign`,
        {
          userIds: selectedEmployeeIds,
        }
      );

      await loadData();
    } catch (error) {
      alert(
        error.response?.data?.message ||
          "Failed to assign employees"
      );
    } finally {
      setAssigningEmployees(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-black p-4 sm:p-6">

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto w-full max-w-7xl"
      >

        {/* Heading */}

        <div className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-center">

          <div className="h-16 w-16 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg">
            <Building2 className="text-white" size={34} />
          </div>

          <div>
            <h1 className="text-3xl font-bold text-white sm:text-4xl">
              Department Management
            </h1>

            <p className="text-slate-400 mt-1">
              Create departments and assign employees.
            </p>
          </div>

        </div>

        {/* Create Department */}

        <motion.form
          whileHover={{ scale: 1.01 }}
          onSubmit={createDepartment}
          className="rounded-3xl border border-white/10 bg-white/5 p-5 shadow-xl backdrop-blur-xl sm:p-8"
        >

          <h2 className="text-2xl font-bold text-white mb-6">
            Create Department
          </h2>

          <div className="grid gap-5 md:grid-cols-2">

            <input
              required
              className="bg-slate-800 border border-slate-700 rounded-xl p-4 text-white outline-none focus:border-blue-500"
              placeholder="Department Name"
              value={form.department_name}
              onChange={(e) =>
                setForm({
                  ...form,
                  department_name: e.target.value,
                })
              }
            />

            <input
              className="bg-slate-800 border border-slate-700 rounded-xl p-4 text-white outline-none focus:border-blue-500"
              placeholder="Description"
              value={form.description}
              onChange={(e) =>
                setForm({
                  ...form,
                  description: e.target.value,
                })
              }
            />

          </div>

          <motion.button
            type="submit"
            disabled={creatingDepartment}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-6 py-3 text-sm font-semibold text-white transition hover:scale-105 sm:px-8 sm:text-base"
          >
            {creatingDepartment ? (
              <>
                <Loader2 className="animate-spin" size={20} />
                Creating...
              </>
            ) : (
              <>
                <PlusCircle size={20} />
                Create Department
              </>
            )}
          </motion.button>

        </motion.form>

        {/* Department List */}

        <div className="mt-10 sm:mt-12">

          <h2 className="mb-6 text-2xl font-bold text-white sm:text-3xl">
            Departments
          </h2>

          <div className="grid gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3">

            {departments.map((department, index) => (

              <motion.div
                key={department.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08 }}
                whileHover={{
                  y: -8,
                  scale: 1.03,
                }}
                className="rounded-3xl bg-gradient-to-br from-indigo-600 to-blue-700 p-6 text-white shadow-xl"
              >

                <Building2 size={40} />

                <h3 className="text-2xl font-bold mt-5">
                  {department.department_name}
                </h3>

                <p className="mt-3 text-blue-100">
                  {department.description || "No Description"}
                </p>

                <div className="mt-6 flex items-center gap-2">

                  <Users size={18} />

                  <span>
                    {department.employee_count} Employees
                  </span>

                </div>

              </motion.div>

            ))}

          </div>

        </div>

        {/* Assign Employees */}

        <motion.form
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          onSubmit={assignEmployees}
          className="mt-10 rounded-3xl border border-white/10 bg-white/5 p-5 shadow-xl backdrop-blur-xl sm:mt-14 sm:p-8"
        >

          <h2 className="text-2xl font-bold text-white mb-6">
            Assign Employees
          </h2>

          <select
            required
            value={selectedDeptId}
            onChange={(e) => {
              const departmentId = e.target.value;
              setSelectedDeptId(departmentId);
              setSelectedEmployeeIds(
                employees
                  .filter((employee) => String(employee.department_id) === departmentId)
                  .map((employee) => employee.id)
              );
            }}
            className="w-full rounded-xl bg-slate-800 border border-slate-700 p-4 text-white outline-none focus:border-blue-500"
          >
            <option value="">
              Select Department
            </option>

            {departments.map((department) => (

              <option
                key={department.id}
                value={department.id}
              >
                {department.department_name}
              </option>

            ))}

          </select>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">

            {employees.map((employee) => (

              <motion.label
                key={employee.id}
                whileHover={{ scale: 1.03 }}
                className="cursor-pointer rounded-2xl bg-slate-800 border border-slate-700 p-5 flex items-center justify-between"
              >

                <div>

                  <h3 className="text-white font-semibold">
                    {employee.name}
                  </h3>

                  <p className="text-slate-400 text-sm">
                    Employee
                  </p>

                </div>

                <input
                  type="checkbox"
                  checked={selectedEmployeeIds.includes(employee.id)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSelectedEmployeeIds((previous) =>
                      checked
                        ? [...new Set([...previous, employee.id])]
                        : previous.filter((id) => id !== employee.id)
                    );
                  }}
                  className="w-5 h-5 accent-blue-600"
                />

              </motion.label>

            ))}

          </div>

          <motion.button
            type="submit"
            disabled={assigningEmployees || !selectedDeptId}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            className="mt-8 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-green-500 px-6 py-3 text-sm font-semibold text-white transition hover:scale-105 sm:px-8 sm:text-base"
          >
            {assigningEmployees ? (
              <>
                <Loader2 className="animate-spin" size={20} />
                Assigning...
              </>
            ) : (
              <>
                <CheckCircle size={20} />
                Assign Employees
              </>
            )}
          </motion.button>

        </motion.form>

      </motion.div>

    </div>
  );
}

export default Departments;