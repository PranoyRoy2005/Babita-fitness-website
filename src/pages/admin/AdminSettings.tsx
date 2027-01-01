import { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input, Textarea } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';

export function AdminSettings() {
  const {
    settings,
    programs,
    achievements,
    testimonials,
    updateSettings,
    updateProgram,
    addAchievement,
    updateAchievement,
    deleteAchievement,
    addTestimonial,
    updateTestimonial,
    deleteTestimonial,
    resetDemoData,
  } = useData();
  const { notify } = useToast();
  const [form, setForm] = useState(settings);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSaveStudio = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
    notify('Studio settings saved', 'Public website content has been updated.');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Settings</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Studio &amp; Website Content
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            Edit every public section—bio, journey, social links, achievements, testimonials, and
            program details—without changing code.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          onClick={() => {
            resetDemoData();
            notify('Defaults restored', 'Editable website defaults have been reset.', 'info');
          }}
        >
          Reset Defaults
        </Button>
      </div>

      {/* Studio, Founder & Contact */}
      <Card padding="lg">
        <CardHeader>
          <div>
            <CardTitle>Brand, About Babita Roy &amp; Contact Details</CardTitle>
            <CardDescription>Changes reflect immediately across the public website.</CardDescription>
          </div>
        </CardHeader>

        <form onSubmit={handleSaveStudio} className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Input
              label="Brand name"
              value={form.brandName}
              onChange={(e) => setForm({ ...form, brandName: e.target.value })}
            />
            <Input
              label="Founder & instructor name"
              value={form.founderName}
              onChange={(e) => setForm({ ...form, founderName: e.target.value })}
            />
          </div>

          <Input
            label="Hero headline"
            value={form.heroTitle}
            onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
          />

          <Textarea
            label="Hero introduction"
            rows={2}
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
          />

          <Textarea
            label="Short instructor intro (Homepage)"
            rows={2}
            value={form.founderBioShort}
            onChange={(e) => setForm({ ...form, founderBioShort: e.target.value })}
          />

          <Textarea
            label="Full biography (About page)"
            rows={4}
            value={form.founderBioFull}
            onChange={(e) => setForm({ ...form, founderBioFull: e.target.value })}
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Textarea
              label="Approach towards student wellness"
              rows={3}
              value={form.wellnessApproach}
              onChange={(e) => setForm({ ...form, wellnessApproach: e.target.value })}
            />
            <Textarea
              label="Professional journey"
              rows={3}
              value={form.professionalJourney}
              onChange={(e) => setForm({ ...form, professionalJourney: e.target.value })}
            />
          </div>

          <Textarea
            label="Teaching philosophy quote"
            rows={2}
            value={form.teachingPhilosophy}
            onChange={(e) => setForm({ ...form, teachingPhilosophy: e.target.value })}
          />

          <div className="grid grid-cols-1 gap-5 border-t border-[#EAE4D7] pt-5 sm:grid-cols-2">
            <Input
              label="Studio / class location"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
            <Input
              label="City / region"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <Input
              label="Contact number"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              label="Email address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Currency symbol"
              value={form.currencySymbol}
              onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
            />
          </div>

          <Input
            label="Class hours note"
            value={form.studioHours}
            onChange={(e) => setForm({ ...form, studioHours: e.target.value })}
          />

          <div className="grid grid-cols-1 gap-5 border-t border-[#EAE4D7] pt-5 sm:grid-cols-2">
            <Input
              label="Instagram handle"
              value={form.instagramHandle}
              onChange={(e) => setForm({ ...form, instagramHandle: e.target.value })}
            />
            <Input
              label="Instagram URL"
              placeholder="https://instagram.com/..."
              value={form.instagramUrl}
              onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
            />
            <Input
              label="Facebook URL"
              placeholder="https://facebook.com/..."
              value={form.facebookUrl}
              onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
            />
            <Input
              label="WhatsApp number (digits with country code)"
              placeholder="919800000000"
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
            />
          </div>

          <div className="pt-2">
            <Button type="submit" leftIcon={<Save className="h-4 w-4" />}>
              Save Studio Settings
            </Button>
          </div>
        </form>
      </Card>

      {/* Editable Program Catalog */}
      <Card padding="lg">
        <CardHeader>
          <div>
            <CardTitle>Yoga Programs, Schedule Notes &amp; Pricing</CardTitle>
            <CardDescription>
              Set fee to 0 to display the editable price note (for example, &ldquo;Shared upon inquiry&rdquo;).
            </CardDescription>
          </div>
        </CardHeader>

        <div className="mt-5 divide-y divide-[#EFEAE0]">
          {programs.map((prog) => (
            <div
              key={prog.id}
              className="grid grid-cols-1 gap-4 py-5 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-4">
                <Input
                  label="Program title"
                  value={prog.name}
                  onChange={(e) => updateProgram(prog.id, { name: e.target.value })}
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  label="Schedule note"
                  value={prog.scheduleNote ?? prog.sessionsPerWeek}
                  onChange={(e) =>
                    updateProgram(prog.id, {
                      scheduleNote: e.target.value,
                      sessionsPerWeek: e.target.value,
                    })
                  }
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  label="Price note (when 0)"
                  value={prog.priceNote ?? ''}
                  onChange={(e) => updateProgram(prog.id, { priceNote: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  label={`Fee (${settings.currencySymbol})`}
                  type="number"
                  min={0}
                  value={String(prog.monthlyFee)}
                  onChange={(e) =>
                    updateProgram(prog.id, { monthlyFee: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Editable Achievements */}
      <Card padding="lg">
        <CardHeader>
          <div>
            <CardTitle>Yoga Achievements &amp; Milestones</CardTitle>
            <CardDescription>Replace placeholders with verified awards, recognitions, or milestones.</CardDescription>
          </div>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() =>
              addAchievement({
                title: 'New Achievement',
                organization: 'Organization',
                year: String(new Date().getFullYear()),
                description: 'Describe this verified milestone.',
                isPlaceholder: false,
              })
            }
          >
            Add Achievement
          </Button>
        </CardHeader>

        <div className="mt-5 divide-y divide-[#EFEAE0]">
          {achievements.map((item) => (
            <div key={item.id} className="space-y-3 py-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <Input
                    label="Title"
                    value={item.title}
                    onChange={(e) => updateAchievement(item.id, { title: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    label="Organization / Event"
                    value={item.organization}
                    onChange={(e) => updateAchievement(item.id, { organization: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Year"
                    value={item.year}
                    onChange={(e) => updateAchievement(item.id, { year: e.target.value })}
                  />
                </div>
              </div>
              <Textarea
                label="Description"
                rows={2}
                value={item.description}
                onChange={(e) => updateAchievement(item.id, { description: e.target.value })}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#4F5D53] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.isPlaceholder}
                    onChange={(e) =>
                      updateAchievement(item.id, { isPlaceholder: e.target.checked })
                    }
                  />
                  Mark as placeholder until verified
                </label>
                <button
                  type="button"
                  onClick={() => {
                    deleteAchievement(item.id);
                    notify('Achievement removed', item.title);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-[#8F2D27] hover:underline cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Editable Testimonials */}
      <Card padding="lg">
        <CardHeader>
          <div>
            <CardTitle>Student Testimonials</CardTitle>
            <CardDescription>Keep marked as placeholder until genuine student feedback is supplied.</CardDescription>
          </div>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() =>
              addTestimonial({
                studentName: 'Student Name',
                programLabel: 'Yoga Program',
                quote: 'Add verified feedback from the student here.',
                isPlaceholder: false,
              })
            }
          >
            Add Testimonial
          </Button>
        </CardHeader>

        <div className="mt-5 divide-y divide-[#EFEAE0]">
          {testimonials.map((item) => (
            <div key={item.id} className="space-y-3 py-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Student name"
                  value={item.studentName}
                  onChange={(e) => updateTestimonial(item.id, { studentName: e.target.value })}
                />
                <Input
                  label="Program label"
                  value={item.programLabel}
                  onChange={(e) => updateTestimonial(item.id, { programLabel: e.target.value })}
                />
              </div>
              <Textarea
                label="Feedback quote"
                rows={2}
                value={item.quote}
                onChange={(e) => updateTestimonial(item.id, { quote: e.target.value })}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#4F5D53] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.isPlaceholder}
                    onChange={(e) =>
                      updateTestimonial(item.id, { isPlaceholder: e.target.checked })
                    }
                  />
                  Mark as placeholder until genuine feedback is supplied
                </label>
                <button
                  type="button"
                  onClick={() => {
                    deleteTestimonial(item.id);
                    notify('Testimonial removed', item.studentName);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-[#8F2D27] hover:underline cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
